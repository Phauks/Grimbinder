/**
 * What this device's camera and processor can do for a call's large picture. Apart from
 * device-check.svelte.ts, so a game doesn't download it before someone presses Test.
 */
import type { Lines } from '#lib/core/sync/call-upload.ts';
import { isEasy, isStrained, sentLook, type SentEntry } from '#lib/core/sync/hd-strain.ts';
import { cameraSize, HD } from '../call-pictures.ts';
import { codecsHere } from '../send-media.ts';

/** The lines `camera` can give, lying down or upright. */
function linesOf(camera: MediaStreamTrack): number {
	const { width, height } = camera.getCapabilities?.() ?? {};
	const now = camera.getSettings();
	return Math.min(width?.max ?? now.width ?? 0, height?.max ?? now.height ?? 0);
}

/**
 * The lines this device's camera gives: the one the call has open, as opening it twice stops the
 * first on an iPhone, or `device`, opened for a moment. 'none' without a camera or leave to use it.
 */
export async function measureCamera(
	open: MediaStreamTrack | undefined,
	device: string | undefined
): Promise<number | 'none'> {
	if (open) return linesOf(open) || 'none';
	const { width, height } = cameraSize(1080);
	try {
		const stream = await navigator.mediaDevices.getUserMedia({
			video: {
				width: { ideal: width },
				height: { ideal: height },
				...(device && { deviceId: device })
			}
		});
		const [camera] = stream.getVideoTracks();
		const lines = linesOf(camera);
		for (const track of stream.getTracks()) track.stop();
		return lines || 'none';
	} catch {
		return 'none';
	}
}

/** Sending gets up to speed for this long before it is measured, for this long. */
const WARM_MS = 1500;
const LOOK_MS = 2500;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A picture with as much moving in it as a face and the room behind it. */
function movingPicture(): { track: MediaStreamTrack; stop: () => void } {
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = [HD.width, HD.height];
	const paint = canvas.getContext('2d')!;
	const noise = document.createElement('canvas');
	[noise.width, noise.height] = [HD.width / 4, HD.height / 4];
	const grain = noise.getContext('2d')!;
	const pixels = grain.createImageData(noise.width, noise.height);
	for (let i = 0; i < pixels.data.length; i += 4)
		pixels.data.set([Math.random() * 255, Math.random() * 255, Math.random() * 255, 255], i);
	grain.putImageData(pixels, 0, 0);
	let step = 0;
	const draw = () => {
		const away = Math.sin(step++ / 10) * 24 - 24;
		paint.drawImage(noise, away, away, HD.width + 48, HD.height + 48);
	};
	draw();
	const timer = setInterval(draw, 1000 / HD.fps);
	const [track] = canvas.captureStream(HD.fps).getVideoTracks();
	return {
		track,
		stop: () => {
			clearInterval(timer);
			track.stop();
		}
	};
}

/**
 * The largest picture this device makes with time to spare, found as a call finds it (hd-watch.ts):
 * it sends itself one of 720 lines for a few seconds. 'unknown' where the browser doesn't say how
 * long that took.
 */
export async function measureProcessor(): Promise<Lines | 'unknown'> {
	const codecs = codecsHere();
	if (!codecs.length) return 'unknown';
	const [from, to] = [new RTCPeerConnection(), new RTCPeerConnection()];
	const picture = movingPicture();
	try {
		from.onicecandidate = ({ candidate }) => void to.addIceCandidate(candidate).catch(() => {});
		to.onicecandidate = ({ candidate }) => void from.addIceCandidate(candidate).catch(() => {});
		const sending = from.addTransceiver(picture.track, {
			direction: 'sendonly',
			sendEncodings: [{ maxBitrate: HD.maxBitrate, maxFramerate: HD.fps }]
		});
		sending.setCodecPreferences(codecs);
		await from.setLocalDescription();
		await to.setRemoteDescription(from.localDescription!);
		await to.setLocalDescription();
		await from.setRemoteDescription(to.localDescription!);
		const look = async () => {
			const report = await sending.sender.getStats();
			return { at: performance.now(), sent: sentLook(report.values() as Iterable<SentEntry>) };
		};
		await wait(WARM_MS);
		const before = await look();
		await wait(LOOK_MS);
		const now = await look();
		if (!before.sent?.spent || !now.sent?.spent) return 'unknown';
		const seconds = (now.at - before.at) / 1000;
		if (isStrained(before.sent, now.sent, seconds)) return 480;
		// Its own connection here is never slow: the browser only hasn't tried more yet.
		delete now.sent.heldBack;
		return isEasy(before.sent, now.sent, seconds) ? 1080 : 720;
	} catch {
		return 'unknown';
	} finally {
		picture.stop();
		from.close();
		to.close();
	}
}
