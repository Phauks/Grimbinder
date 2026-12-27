/**
 * A camera's picture with what's behind its person blurred (Trevor, 2026-12-26). The track it
 * gives stands in for the camera's everywhere (sent, shown, recorded), so the sharp room never
 * gets further than this file. Until the person is found, and whenever they can't be, the whole
 * picture is blurred rather than shown.
 */
import { blur } from './blur-state.svelte.ts';
import { lookGap, modelFor, STALE_MS } from './pace.ts';
import { makePainter } from './painter.ts';
import SegmentWorker from './segment.worker.ts?worker';
import type { SegmentAnswer, SegmentJob } from './segment.worker.ts';
import TickWorker from './tick.worker.ts?worker';

/** The longest side of the picture the person is looked for in; the models take about this. */
const LOOK_SIZE = 256;
/** How long to wait for the camera's first picture before handing the track over. */
const FIRST_PICTURE_MS = 1500;

/** Takes `camera` over: stopping the track it gives stops the camera too. */
export async function blurredCamera(camera: MediaStreamTrack): Promise<MediaStreamTrack> {
	const video = document.createElement('video');
	video.muted = true;
	video.playsInline = true;
	video.srcObject = new MediaStream([camera]);
	await Promise.race([
		video.play().catch(() => {}),
		new Promise((resolve) => setTimeout(resolve, FIRST_PICTURE_MS))
	]);

	const painter = makePainter();
	const settings = camera.getSettings();
	const size = () => ({
		width: video.videoWidth || settings.width || 640,
		height: video.videoHeight || settings.height || 480
	});
	painter.resize(size().width, size().height);

	const finder = new SegmentWorker();
	const say = (job: SegmentJob, transfer: Transferable[] = []) => finder.postMessage(job, transfer);
	let looking = false;
	let nextLook = 0;
	let foundAt = 0;
	const lost = () => {
		blur.failed = true;
		painter.mask(undefined);
	};
	finder.onmessage = ({ data }: MessageEvent<SegmentAnswer>) => {
		looking = false;
		if ('failed' in data) {
			console.warn('background blur', data.failed);
			// Not asked again: a device that can't run it won't the next time either.
			nextLook = Infinity;
			return lost();
		}
		blur.failed = false;
		foundAt = performance.now();
		nextLook = foundAt + lookGap(data.cost, data.chip);
		painter.mask(data.mask);
	};
	finder.onerror = lost;
	blur.failed = false;
	say({ model: modelFor(size().width, size().height) });

	const look = async () => {
		const { width, height } = size();
		const scale = LOOK_SIZE / Math.max(width, height);
		looking = true;
		try {
			const picture = await createImageBitmap(video, {
				resizeWidth: Math.round(width * scale),
				resizeHeight: Math.round(height * scale)
			});
			say({ picture }, [picture]);
		} catch {
			looking = false;
		}
	};

	let shown = -1;
	const draw = () => {
		if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.currentTime === shown)
			return;
		shown = video.currentTime;
		painter.resize(size().width, size().height);
		const now = performance.now();
		if (foundAt && now - foundAt > STALE_MS) painter.mask(undefined);
		painter.draw(video);
		if (!looking && now >= nextLook) void look();
	};
	draw();

	const [track] = painter.canvas.captureStream().getVideoTracks();
	const ticker = new TickWorker();
	ticker.onmessage = draw;
	ticker.postMessage(1000 / (settings.frameRate || 24));

	return standIn(track, camera, () => {
		ticker.terminate();
		finder.terminate();
		painter.close();
		video.srcObject = null;
		blur.failed = false;
	});
}

/** Makes `track` answer for `camera`: its device, its size, and the system stopping it. */
function standIn(
	track: MediaStreamTrack,
	camera: MediaStreamTrack,
	done: () => void
): MediaStreamTrack {
	const stop = track.stop.bind(track);
	const settings = track.getSettings.bind(track);
	const end = () => {
		if (track.readyState === 'ended') return;
		stop();
		camera.stop();
		done();
	};
	Object.defineProperties(track, {
		stop: { value: end },
		getSettings: {
			value: () => {
				const { width, height, frameRate, deviceId, facingMode } = camera.getSettings();
				return { ...settings(), width, height, frameRate, deviceId, facingMode };
			}
		},
		getCapabilities: { value: () => camera.getCapabilities?.() ?? {} },
		applyConstraints: {
			value: (constraints?: MediaTrackConstraints) => camera.applyConstraints(constraints)
		},
		muted: { get: () => camera.muted }
	});
	for (const change of ['mute', 'unmute'])
		camera.addEventListener(change, () => track.dispatchEvent(new Event(change)));
	// The system stopped the camera (stopping it ourselves doesn't say so).
	camera.addEventListener('ended', () => {
		end();
		track.dispatchEvent(new Event('ended'));
	});
	return track;
}
