/**
 * What this device's camera and processor can do for a call's large picture. Apart from
 * device-check.svelte.ts, so a game doesn't download it before someone presses Test.
 */
import type { Lines } from '#lib/core/sync/call-upload.ts';
import {
	isEasy,
	isStrained,
	sentLook,
	STRAIN_MS,
	STRAINED_LOOKS,
	type SentEntry
} from '#lib/core/sync/hd-strain.ts';
import { cameraSize, LARGE_PICTURES } from '../call-pictures.ts';
import { codecsHere } from '../send-media.ts';

/** The lines `camera` can give, lying down or upright. */
function linesOf(camera: MediaStreamTrack): number {
	const { width, height } = camera.getCapabilities?.() ?? {};
	const now = camera.getSettings();
	return Math.min(width?.max ?? now.width ?? 0, height?.max ?? now.height ?? 0);
}

/** A camera found, and `close`, for one that was opened to find it. */
export interface CameraFound {
	lines: number | 'none';
	close(): void;
}

/**
 * The lines this device's camera gives: the one the call has open, as opening it twice stops the
 * first on an iPhone, or `device`, open until `close`. 'none' without a camera or leave to use it.
 */
export async function measureCamera(
	open: MediaStreamTrack | undefined,
	device: string | undefined
): Promise<CameraFound> {
	if (open) return { lines: linesOf(open) || 'none', close: () => {} };
	const { width, height } = cameraSize(1080);
	try {
		const stream = await navigator.mediaDevices.getUserMedia({
			video: {
				width: { ideal: width },
				height: { ideal: height },
				...(device && { deviceId: device })
			}
		});
		return {
			lines: linesOf(stream.getVideoTracks()[0]) || 'none',
			close: () => stream.getTracks().forEach((track) => track.stop())
		};
	} catch {
		return { lines: 'none', close: () => {} };
	}
}

/** A picture has this long to reach its full size, then this long to settle before it counts. */
const GROW_MS = 6000;
const SETTLE_MS = 1000;
const POLL_MS = 250;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Picture = (typeof LARGE_PICTURES)[Lines];

/** How much of the picture moves, as a face and shoulders do in front of a still room. */
const MOVING = { width: 0.6, height: 0.9 };

/**
 * A picture about as much work as a recorded face (within a fifth in Chromium at 720 and 1080
 * lines, 2026-12-31). One that moves all over took half as much again.
 */
function movingPicture({ width, height, fps }: Picture): {
	track: MediaStreamTrack;
	stop: () => void;
} {
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = [width, height];
	const paint = canvas.getContext('2d')!;
	const noise = document.createElement('canvas');
	[noise.width, noise.height] = [width / 16, Math.ceil(height / 16)];
	const grain = noise.getContext('2d')!;
	const pixels = grain.createImageData(noise.width, noise.height);
	for (let i = 0; i < pixels.data.length; i += 4)
		pixels.data.set([Math.random() * 255, Math.random() * 255, Math.random() * 255, 255], i);
	grain.putImageData(pixels, 0, 0);
	paint.drawImage(noise, 0, 0, width, height);
	const [across, down] = [width * MOVING.width, height * MOVING.height];
	let step = 0;
	const draw = () => {
		const away = Math.sin(step++ / 10) * 24;
		const [x, y] = [(width - across) / 2 + away, (height - down) / 2 + away / 2];
		const [w, h] = [noise.width * MOVING.width, noise.height * MOVING.height];
		paint.drawImage(noise, 0, 0, w, h, x, y, across, down);
	};
	draw();
	const timer = setInterval(draw, 1000 / fps);
	const [track] = canvas.captureStream(fps).getVideoTracks();
	return {
		track,
		stop: () => {
			clearInterval(timer);
			track.stop();
		}
	};
}

/** How sending a picture went: 'unknown' where the browser doesn't say, or never sent it whole. */
type Went = 'strained' | 'fine' | 'easy' | 'unknown';

/** Sends itself a picture of `lines` until it is known how that goes, judged as in a call. */
async function trySending(lines: Lines, codecs: RTCRtpCodec[]): Promise<Went> {
	const size = LARGE_PICTURES[lines];
	const [from, to] = [new RTCPeerConnection(), new RTCPeerConnection()];
	const picture = movingPicture(size);
	try {
		from.onicecandidate = ({ candidate }) => void to.addIceCandidate(candidate).catch(() => {});
		to.onicecandidate = ({ candidate }) => void from.addIceCandidate(candidate).catch(() => {});
		const sending = from.addTransceiver(picture.track, {
			direction: 'sendonly',
			sendEncodings: [{ maxBitrate: size.maxBitrate, maxFramerate: size.fps }]
		});
		const { sender } = sending;
		sending.setCodecPreferences(codecs);
		// Or Chrome starts at 240 lines, and a short test measures only that.
		const parameters = sender.getParameters();
		parameters.degradationPreference = 'maintain-resolution';
		await sender.setParameters(parameters).catch(() => {});
		await from.setLocalDescription();
		await to.setRemoteDescription(from.localDescription!);
		await to.setLocalDescription();
		await from.setRemoteDescription(to.localDescription!);
		const entries = async () => [...((await sender.getStats()).values() as Iterable<SentEntry>)];
		const look = async () => ({ at: performance.now(), sent: sentLook(await entries()) });
		const whole = async () =>
			(await entries()).some((e) => e.type === 'outbound-rtp' && e.frameHeight === size.height);
		const until = performance.now() + GROW_MS;
		while (!(await whole())) {
			if (performance.now() > until) return 'unknown';
			await wait(POLL_MS);
		}
		await wait(SETTLE_MS);
		let before = await look();
		for (let i = 0; i < STRAINED_LOOKS; i++) {
			await wait(STRAIN_MS);
			const now = await look();
			if (!before.sent?.spent || !now.sent?.spent) return 'unknown';
			const seconds = (now.at - before.at) / 1000;
			if (!isStrained(before.sent, now.sent, seconds)) {
				// Its own connection here is never slow: the browser only hasn't tried more yet.
				delete now.sent.heldBack;
				return isEasy(before.sent, now.sent, seconds) ? 'easy' : 'fine';
			}
			before = now;
		}
		return 'strained';
	} finally {
		picture.stop();
		from.close();
		to.close();
	}
}

/**
 * The largest picture this device makes with time to spare, found as a call finds it (hd-watch.ts):
 * it sends itself one of 720 lines for a few seconds, and one of 1080 if that was easy. 'unknown'
 * where the browser doesn't say how long that took. A browser says whether a video chip makes the
 * pictures only while a camera or microphone is open, so keep the camera open meanwhile.
 */
export async function measureProcessor(): Promise<Lines | 'unknown'> {
	const codecs = codecsHere();
	if (!codecs.length) return 'unknown';
	try {
		const went = await trySending(720, codecs);
		if (went === 'unknown') return 'unknown';
		if (went === 'strained') return 480;
		if (went === 'fine') return 720;
		const larger = await trySending(1080, codecs);
		return larger === 'fine' || larger === 'easy' ? 1080 : 720;
	} catch {
		return 'unknown';
	}
}
