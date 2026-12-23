import { describe, expect, it } from 'vitest';
import {
	CLIP_ENDED_HEADER,
	CLIP_MAX_BYTES,
	CLIPS_PER_PERSON,
	camerasKey
} from '../../src/lib/core/record/camera-clips.ts';
import {
	endedKey,
	keyHash,
	lineKey,
	lineMetadata,
	LISTEN_KEY_HEADER,
	peopleKey,
	timelineKey,
	type RecordingListing
} from '../../src/lib/core/record/recording.ts';
import { handleRecordings } from './routes.ts';

/** A bucket in memory, enough of R2 for the routes. */
function bucket() {
	type File = { body: string | ArrayBuffer; meta?: Record<string, string>; type?: string };
	const files = new Map<string, File>();
	const object = (key: string) => {
		const file = files.get(key);
		if (!file) return null;
		const text = typeof file.body === 'string' ? file.body : '';
		return {
			key,
			body: file.body,
			size: typeof file.body === 'string' ? file.body.length : file.body.byteLength,
			customMetadata: file.meta,
			httpMetadata: { contentType: file.type },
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
			options?: {
				customMetadata?: Record<string, string>;
				httpMetadata?: { contentType?: string };
			}
		) =>
			void files.set(key, {
				body,
				meta: options?.customMetadata,
				type: options?.httpMetadata?.contentType
			}),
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

async function recordingWith(filmed: string[], owner?: string) {
	const { files, r2 } = bucket();
	const keys = { [await keyHash(ANN_KEY)]: 'ann', [await keyHash(BOB_KEY)]: 'bob' };
	files.set(peopleKey(ID), {
		body: JSON.stringify({ keys, names: {}, startedAt: Date.now() - 60_000, owner })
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
	const get = (key: string, path = '') => {
		const url = new URL(`https://x/api/recordings/${ID}${path}`);
		return handleRecordings(new Request(url, { headers: { [LISTEN_KEY_HEADER]: key } }), env, url);
	};
	return { files, env, put, get };
}

/** A line Ann said that only Ann heard, as in a private talk, and one Bob heard too. */
function addLines(files: ReturnType<typeof bucket>['files']) {
	const at = Date.now() - 30_000;
	const line = (id: string, readers: string[]) =>
		files.set(lineKey(ID, id), {
			body: 'opus',
			meta: lineMetadata({ id, speaker: 'ann', startedAt: at, endedAt: at + 1_000, readers })
		});
	line(PRIVATE_LINE, ['ann']);
	line(TOWN_LINE, ['ann', 'bob']);
}
const PRIVATE_LINE = '11111111-1111-1111-1111-111111111111';
const TOWN_LINE = '22222222-2222-2222-2222-222222222222';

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

describe('playing a recording back', () => {
	const now = Date.now();

	it('lists the lines someone heard and every camera clip, and plays a clip', async () => {
		const { files, put, get } = await recordingWith(['ann']);
		addLines(files);
		await put(ANN_KEY, now - 5_000, now, new Uint8Array([1, 2, 3]));
		const bob = (await (await get(BOB_KEY))?.json()) as RecordingListing;
		expect(bob.lines.map((line) => line.id)).toEqual([TOWN_LINE]);
		expect(bob.clips).toEqual([{ speaker: 'ann', startedAt: now - 5_000, endedAt: now }]);
		expect(bob.owner).toBeUndefined();
		const clip = await get(BOB_KEY, `/clips/ann/${now - 5_000}`);
		expect(clip?.status).toBe(200);
		expect(clip?.headers.get('Content-Type')).toBe('video/webm');
		expect((await get(BOB_KEY, `/clips/ann/${now - 1}`))?.status).toBe(404);
		expect((await get(BOB_KEY, `/lines/${PRIVATE_LINE}`))?.status).toBe(404);
	});

	it('opens everything to the owner, but only after the game ends', async () => {
		const { files, get } = await recordingWith([], 'bob');
		addLines(files);
		files.set(timelineKey(ID), { body: '[]' });
		const before = (await (await get(BOB_KEY))?.json()) as RecordingListing;
		expect(before).toMatchObject({ owner: true, all: false, lines: [{ id: TOWN_LINE }] });
		expect(before.timeline).toBeUndefined();
		expect((await get(BOB_KEY, `/lines/${PRIVATE_LINE}`))?.status).toBe(404);
		expect((await get(BOB_KEY, '/timeline'))?.status).toBe(404);

		files.set(endedKey(ID), { body: JSON.stringify({ endedAt: now }) });
		const after = (await (await get(BOB_KEY))?.json()) as RecordingListing;
		expect(after).toMatchObject({ owner: true, all: true, endedAt: now, timeline: true });
		expect(after.lines.map((line) => line.id).sort()).toEqual([PRIVATE_LINE, TOWN_LINE]);
		expect(after.bytes).toBeGreaterThan(0);
		expect((await get(BOB_KEY, `/lines/${PRIVATE_LINE}`))?.status).toBe(200);
		expect((await get(BOB_KEY, '/timeline'))?.status).toBe(200);
	});

	it('never opens everything to anyone but the owner', async () => {
		const { files, get } = await recordingWith([], 'bob');
		addLines(files);
		files.set(endedKey(ID), { body: JSON.stringify({ endedAt: now }) });
		files.set(lineKey(ID, PRIVATE_LINE), {
			body: 'opus',
			meta: lineMetadata({
				id: PRIVATE_LINE,
				speaker: 'bob',
				startedAt: now - 9_000,
				endedAt: now - 8_000,
				readers: ['bob']
			})
		});
		const ann = (await (await get(ANN_KEY))?.json()) as RecordingListing;
		expect(ann.all).toBeUndefined();
		expect(ann.lines.map((line) => line.id)).toEqual([TOWN_LINE]);
		expect((await get(ANN_KEY, `/lines/${PRIVATE_LINE}`))?.status).toBe(404);
	});
});
