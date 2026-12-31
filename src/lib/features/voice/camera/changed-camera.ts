/**
 * A camera's picture changed on this device before anyone gets it: its background blurred
 * (blur/blur-step.ts), its person's face kept in the middle (centre/centre-step.ts), or both,
 * each a step that draws what the one before it drew. The track it gives stands in for the
 * camera's everywhere (sent, shown, recorded), so what a step hides never gets further than here.
 */
import TickWorker from './tick.worker.ts?worker';

/** How long to wait for the camera's first picture before handing the track over. */
const FIRST_PICTURE_MS = 1500;

export interface PictureSize {
	width: number;
	height: number;
}

/** One change to every picture. */
export interface CameraStep {
	/** The changed picture, the camera's own size. */
	readonly canvas: HTMLCanvasElement;
	/** Draws `picture`, the camera's or the last step's of it; `video` is the camera itself. */
	draw(picture: CanvasImageSource, video: HTMLVideoElement, size: PictureSize): void;
	close(): void;
}

/** Takes `camera` over: stopping the track it gives stops the camera too. */
export async function changedCamera(
	camera: MediaStreamTrack,
	makeSteps: readonly [(size: PictureSize) => CameraStep, ...((size: PictureSize) => CameraStep)[]]
): Promise<MediaStreamTrack> {
	const video = document.createElement('video');
	video.muted = true;
	video.playsInline = true;
	video.srcObject = new MediaStream([camera]);
	await Promise.race([
		video.play().catch(() => {}),
		new Promise((resolve) => setTimeout(resolve, FIRST_PICTURE_MS))
	]);

	const settings = camera.getSettings();
	const size = (): PictureSize => ({
		width: video.videoWidth || settings.width || 640,
		height: video.videoHeight || settings.height || 480
	});
	const steps = makeSteps.map((make) => make(size()));

	let shown = -1;
	const draw = () => {
		if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.currentTime === shown)
			return;
		shown = video.currentTime;
		let picture: CanvasImageSource = video;
		for (const step of steps) {
			step.draw(picture, video, size());
			picture = step.canvas;
		}
	};
	draw();

	const [track] = steps.at(-1)!.canvas.captureStream().getVideoTracks();
	const ticker = new TickWorker();
	ticker.onmessage = draw;
	ticker.postMessage(1000 / (settings.frameRate || 24));

	return standIn(track, camera, () => {
		ticker.terminate();
		for (const step of steps) step.close();
		video.srcObject = null;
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
