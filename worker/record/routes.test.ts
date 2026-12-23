import { describe, expect, it } from 'vitest';
import {
	CLIP_ENDED_HEADER,
	CLIP_MAX_BYTES,
	CLIPS_PER_PERSON,
	camerasKey
} from '../../src/lib/core/record/camera-clips.ts';
import { keyHash, LISTEN_KEY_HEADER, peopleKey } from '../../src/lib/core/record/recording.ts';
import { handleRecordings } from './routes.ts';

/** A bucket in memory, enough of R2 for the routes. */
function bucket() {
	const files = new Map<string, { body: string | ArrayBuffer; meta?: Record<string, string> }>();
	const object = (key: string) => {
		const file = files.get(key);
		if (!file) return null;
		const text = typeof file.body === 'string' ? file.body : '';
		return {
			key,
			body: file.body,
			customMetadata: file.meta,
			json: async () => JSON.parse(text),
			text: async () => text
		};
	};
	const r2 = {
		get: async (key: string) => object(key),
		head: async (key: string) => object(key),
		put: async (
			key: string,
			body: string | ArrayBuffer,
			options?: { customMetadata?: Record<string, string> }
		) => void files.set(key, { body, meta: options?.customMetadata }),
		delete: async (keys: string[]) => keys.forEach((key) => files.delete(key)),
		list: async ({ prefix }: { prefix: string }) => ({
			objects: [...files.keys()].filter((k) => k.startsWith(prefix)).map((key) => object(key)),
			truncated: false
		})
	} as unknown as R2Bucket;
	return { files, r2 };
}

const ID = 'a'.repeat(64);
const ANN_KEY = 'b'.repeat(64);
const BOB_KEY = 'c'.repeat(64);

async function recordingWith(filmed: string[]) {
	const { files, r2 } = bucket();
	const keys = { [await keyHash(ANN_KEY)]: 'ann', [await keyHash(BOB_KEY)]: 'bob' };
	files.set(peopleKey(ID), {
		body: JSON.stringify({ keys, names: {}, startedAt: Date.now() - 60_000 })
	});
	files.set(camerasKey(ID), { body: JSON.stringify(filmed) });
	const env = { ENVIRONMENT: 'preview', RECORDINGS: r2 };
	const put = (key: string, start: number, end: number, body: BodyInit, type = 'video/webm') => {
		const url = new URL(`https://x/api/recordings/${ID}/cameras/${start}`);
		const request = new Request(url, {
			method: 'PUT',
			body,
			headers: { [LISTEN_KEY_HEADER]: key, [CLIP_ENDED_HEADER]: String(end), 'Content-Type': type }
		});
		return handleRecordings(request, env, url);
	};
	return { files, env, put };
}

describe("a clip of someone's own camera", () => {
	const now = Date.now();

	it('is kept under their name while the room films them', async () => {
		const { files, put } = await recordingWith(['ann']);
		const answer = await put(ANN_KEY, now - 5_000, now, new Uint8Array([1, 2, 3]));
		expect(answer?.status).toBe(200);
		const kept = files.get(`rec/${ID}/cameras/ann/${now - 5_000}`);
		expect(kept?.meta).toEqual({
			speaker: 'ann',
			startedAt: String(now - 5_000),
			endedAt: String(now)
		});
	});

	it('is refused for someone the room does not film, or with a wrong key', async () => {
		const { files, put } = await recordingWith(['ann']);
		expect((await put(BOB_KEY, now - 5_000, now, 'x'))?.status).toBe(403);
		expect((await put('d'.repeat(64), now - 5_000, now, 'x'))?.status).toBe(404);
		expect([...files.keys()].some((k) => k.includes('/cameras/'))).toBe(false);
	});

	it('is refused when it is not a video, runs backwards or is too large', async () => {
		const { put } = await recordingWith(['ann']);
		expect((await put(ANN_KEY, now - 5_000, now, 'x', 'audio/webm'))?.status).toBe(415);
		expect((await put(ANN_KEY, now, now - 5_000, 'x'))?.status).toBe(400);
		const big = new Uint8Array(CLIP_MAX_BYTES + 1);
		expect((await put(ANN_KEY, now - 5_000, now, big))?.status).toBe(413);
	});

	it('is refused when it began before the recording, or when they already have the most clips', async () => {
		const { files, put } = await recordingWith(['ann']);
		expect((await put(ANN_KEY, now - 120_000, now - 100_000, 'x'))?.status).toBe(400);
		for (let i = 0; i < CLIPS_PER_PERSON; i++)
			files.set(`rec/${ID}/cameras/ann/${i}`, { body: 'x' });
		expect((await put(ANN_KEY, now - 5_000, now, 'x'))?.status).toBe(429);
	});

	it('goes with their voice when they delete what was recorded of them', async () => {
		const { files, env, put } = await recordingWith(['ann']);
		await put(ANN_KEY, now - 5_000, now, 'x');
		const url = new URL(`https://x/api/recordings/${ID}/voice`);
		const request = new Request(url, {
			method: 'DELETE',
			headers: { [LISTEN_KEY_HEADER]: ANN_KEY }
		});
		const answer = await handleRecordings(request, env, url);
		expect(await answer?.json()).toEqual({ deleted: 1 });
		expect([...files.keys()].some((k) => k.includes('/cameras/ann/'))).toBe(false);
		// A clip begun before the Delete, arriving after it, is refused.
		expect((await put(ANN_KEY, now - 5_000, now, 'x'))?.status).toBe(400);
	});
});
