import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EASY_LOOKS, STRAIN_MS, STRAINED_LOOKS } from '#lib/core/sync/hd-strain.ts';
import { SentCamera } from './sent-camera.ts';

/** How much of the time making pictures takes, or nothing from a browser that doesn't say. */
let share: number | undefined;
let camera: MediaStreamTrack;
let sent: SentCamera;
let limits: RTCRtpEncodingParameters;

/** Copies of the camera on their way: any one holds it to its old size, as in Chrome. */
let copies: number;

/** A camera that gives at most this many lines, and says so unless it's `silent`. */
function cameraOf(most: number, silent = false): MediaStreamTrack {
	const size = { width: 960, height: 720 };
	const track = {
		addEventListener: () => {},
		stop: () => {},
		readyState: 'live',
		muted: false,
		getSettings: () => size,
		applyConstraints: vi.fn(async ({ height }: { height: { ideal: number } }) => {
			const held = copies > 0 ? 720 : most;
			size.height = Math.min(held, height.ideal);
			size.width = height.ideal > held ? 1280 : (size.height * 4) / 3;
		}),
		getCapabilities: silent ? undefined : () => ({ width: { max: 1920 }, height: { max: most } })
	} as unknown as MediaStreamTrack;
	track.clone = () => {
		copies += 1;
		return { ...track, stop: () => void (copies -= 1) } as MediaStreamTrack;
	};
	return track;
}
function sender(encoding: RTCRtpEncodingParameters): RTCRtpSender {
	let spent = 0;
	return {
		getParameters: () => ({ encodings: [encoding] }),
		setParameters: async () => {},
		replaceTrack: async () => {},
		getStats: async () => {
			spent += ((share ?? 0) * STRAIN_MS) / 1000;
			const said = share === undefined ? {} : { totalEncodeTime: spent };
			return new Map([['out', { type: 'outbound-rtp', ...said }]]);
		}
	} as unknown as RTCRtpSender;
}
function sends(most = 1080, silent = false): void {
	copies = 0;
	camera = cameraOf(most, silent);
	limits = {};
	const senders = [sender({}), sender(limits)];
	const local = { getVideoTracks: () => [camera] } as unknown as MediaStream;
	sent = new SentCamera(
		{ muted: { video: false }, local },
		() => senders,
		() => {},
		() => {}
	);
}
const looks = (n: number) => vi.advanceTimersByTimeAsync(n * STRAIN_MS);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
	sent.stop();
	vi.useRealTimers();
});

it('goes from 720 to 1080 lines once 720 were easy, and opens the camera up for them', async () => {
	sends();
	share = 0.15;
	await sent.showLarge(1080);
	expect(sent.lines).toBe(720);
	await looks(EASY_LOOKS + 1);
	expect(sent.lines).toBe(1080);
	expect(camera.getSettings().height).toBe(1080);
	expect(limits).toMatchObject({ maxBitrate: 1_200_000, scaleResolutionDownBy: 1 });
	// Found once for the whole call.
	await sent.showLarge(undefined);
	await sent.showLarge(1080);
	expect(sent.lines).toBe(1080);
});

it('goes back down a size at a time when that is too much, and closes the camera down', async () => {
	sends();
	share = 0.15;
	await sent.showLarge(1080);
	await looks(EASY_LOOKS + 1);
	share = 0.8;
	await looks(STRAINED_LOOKS + 1);
	expect(sent.lines).toBe(720);
	expect(camera.getSettings().height).toBe(720);
	await looks(STRAINED_LOOKS + 1);
	expect(sent.lines).toBe(480);
	share = 0.05;
	await looks(10);
	expect(sent.lines).toBe(480);
});

it.each([
	['the room wants no more', 720, 1080, 0.1],
	['the camera has no more', 1080, 720, 0.1],
	['720 were not easy', 1080, 1080, 0.4],
	['the browser doesn’t say how busy it is', 1080, 1080, undefined]
] as const)('stays at 720 lines when %s', async (_, wanted, most, busy) => {
	sends(most);
	share = busy;
	await sent.showLarge(wanted);
	await looks(10);
	expect(sent.lines).toBe(720);
	expect(limits.maxBitrate).toBe(600_000);
});

it('leaves a camera of 720 lines in its own shape when it only finds out by trying', async () => {
	sends(720, true);
	share = 0.1;
	await sent.showLarge(1080);
	await looks(10);
	expect(sent.lines).toBe(720);
	expect(camera.getSettings()).toEqual({ width: 960, height: 720 });
});
