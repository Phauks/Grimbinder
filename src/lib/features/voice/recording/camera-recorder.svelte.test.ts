import { describe, expect, it } from 'vitest';
import { CLIP_ENDED_HEADER, CLIP_QUIET_MS } from '#lib/core/record/camera-clips.ts';
import { LISTEN_KEY_HEADER } from '#lib/core/record/recording.ts';
import { CameraRecorder, filmType, type CameraNow } from './camera-recorder.ts';

/** A camera to film: a canvas that keeps drawing, as a real camera keeps sending. */
function camera(): { track: MediaStreamTrack; stop: () => void } {
	const canvas = document.createElement('canvas');
	canvas.width = 64;
	canvas.height = 48;
	const draw = canvas.getContext('2d')!;
	let n = 0;
	const timer = setInterval(() => {
		draw.fillStyle = n++ % 2 ? 'red' : 'blue';
		draw.fillRect(0, 0, 64, 48);
	}, 30);
	const [track] = canvas.captureStream(30).getVideoTracks();
	return { track: track!, stop: () => (clearInterval(timer), track!.stop()) };
}

const recording = { id: 'a'.repeat(64), key: 'b'.repeat(64) };

describe("filming this device's own camera", () => {
	it('films while its owner talks, and sends the clip with its times and the listen key', async () => {
		expect(filmType()).toBeDefined();
		const sent: { url: string; init: RequestInit }[] = [];
		const recorder = new CameraRecorder(async (url, init) => {
			sent.push({ url, init });
			return new Response('Saved');
		});
		const { track, stop } = camera();
		const at = (now: number, over: Partial<CameraNow> = {}): CameraNow => ({
			recorded: true,
			open: true,
			cameraOn: true,
			micOn: true,
			track,
			recording,
			talkedAt: 1_000,
			now,
			...over
		});
		recorder.follow(at(1_000));
		await new Promise((r) => setTimeout(r, 400));
		recorder.follow(at(1_000 + CLIP_QUIET_MS));
		await expect.poll(() => sent.length).toBe(1);
		const [{ url, init }] = sent as [{ url: string; init: RequestInit }];
		expect(url).toBe(`/api/recordings/${recording.id}/cameras/1000`);
		expect(init.method).toBe('PUT');
		const headers = init.headers as Record<string, string>;
		expect(headers[LISTEN_KEY_HEADER]).toBe(recording.key);
		expect(Number(headers[CLIP_ENDED_HEADER])).toBeGreaterThan(0);
		expect(headers['Content-Type']).toMatch(/^video\/(webm|mp4)$/);
		expect((init.body as Blob).size).toBeGreaterThan(0);
		stop();
	});

	it('films nobody the room does not film', async () => {
		const sent: string[] = [];
		const recorder = new CameraRecorder(async (url) => {
			sent.push(url);
			return new Response('');
		});
		const { track, stop } = camera();
		const base = {
			open: true,
			cameraOn: true,
			micOn: true,
			track,
			recording,
			talkedAt: 1_000,
			now: 1_000
		};
		recorder.follow({ ...base, recorded: false });
		recorder.follow({ ...base, recorded: true, recording: undefined });
		recorder.drop();
		await new Promise((r) => setTimeout(r, 200));
		expect(sent).toEqual([]);
		stop();
	});

	it('throws a clip away, unsent, when its owner says no while it is filmed', async () => {
		const sent: string[] = [];
		const recorder = new CameraRecorder(async (url) => {
			sent.push(url);
			return new Response('');
		});
		const { track, stop } = camera();
		const base = {
			recorded: true,
			open: true,
			cameraOn: true,
			micOn: true,
			track,
			recording,
			talkedAt: 1_000,
			now: 1_000
		};
		recorder.follow(base);
		await new Promise((r) => setTimeout(r, 300));
		recorder.follow({ ...base, now: 1_100, recorded: false });
		await new Promise((r) => setTimeout(r, 300));
		expect(sent).toEqual([]);
		stop();
	});
});
