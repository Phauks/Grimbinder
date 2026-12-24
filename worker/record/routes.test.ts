import { buildTimeline, TIMELINE_FORMAT } from '../../src/lib/core/record/timeline.ts';
import { describe, expect, it, vi } from 'vitest';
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
	ownedKey,
	peopleKey,
	recordedKey,
	timelineKey,
	type RecordingListing,
	type RecordingPeople
} from '../../src/lib/core/record/recording.ts';
import { STORYTELLER } from '../../src/lib/core/sync/room-voice.ts';
import type { AccountEnv } from '../account/objects.ts';
import type { RecordEnv } from '../room-record.ts';

// Signed in as the account a request's cookie names (worker/account/routes.ts in the app).
vi.mock('../account/routes.ts', () => ({
	getUser: async (request: Request) => {
		const account = /account=([\w-]+)/.exec(request.headers.get('Cookie') ?? '')?.[1];
		return account ? { userId: account } : undefined;
	}
}));
const { handleRecordings } = await import('./routes.ts');
const { forgetOwned } = await import('./space.ts');
const { forgetRecorded, recordingRooms } = await import('./recorded.ts');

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
		// A page at a time, as R2 lists: up to 1,000 keys, then a cursor for the next.
		list: async ({ prefix, cursor }: { prefix: string; cursor?: string }) => {
			const keys = [...files.keys()].filter((k) => k.startsWith(prefix)).sort();
			const start = Number(cursor ?? 0);
			const page = keys.slice(start, start + 1000);
			const truncated = start + 1000 < keys.length;
			return {
				objects: page.map((key) => object(key)),
				truncated,
				...(truncated && { cursor: String(start + 1000) })
			};
		}
	} as unknown as R2Bucket;
	return { files, r2 };
}

const ID = 'a'.repeat(64);
const ANN_KEY = 'b'.repeat(64);
const BOB_KEY = 'c'.repeat(64);

async function recordingWith(filmed: string[], people: Partial<RecordingPeople> = {}) {
	const { files, r2 } = bucket();
	const keys = { [await keyHash(ANN_KEY)]: 'ann', [await keyHash(BOB_KEY)]: 'bob' };
	files.set(peopleKey(ID), {
		body: JSON.stringify({ keys, names: {}, startedAt: Date.now() - 60_000, ...people })
	});
	files.set(camerasKey(ID), { body: JSON.stringify(filmed) });
	const env = { ENVIRONMENT: 'preview', RECORDINGS: r2 } as unknown as RecordEnv & AccountEnv;
	const put = (key: string, start: number, end: number, body: BodyInit, type = 'video/webm') => {
		const url = new URL(`https://x/api/recordings/${ID}/cameras/${start}`);
		const request = new Request(url, {
			method: 'PUT',
			body,
			headers: { [LISTEN_KEY_HEADER]: key, [CLIP_ENDED_HEADER]: String(end), 'Content-Type': type }
		});
		return handleRecordings(request, env, url);
	};
	/** A GET with a listen key, signed in as `account` if given. */
	const get = (key: string | undefined, path = '', account?: string) => {
		const url = new URL(`https://x/api/recordings/${ID}${path}`);
		const headers: Record<string, string> = {};
		if (key) headers[LISTEN_KEY_HEADER] = key;
		if (account) headers.Cookie = `account=${account}`;
		return handleRecordings(new Request(url, { headers }), env, url);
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

	it('opens everything to the owner, signed in, but only after the game ends', async () => {
		const { files, get } = await recordingWith([], { ownerAccount: 'acct-bob' });
		addLines(files);
		files.set(timelineKey(ID), { body: '[]' });
		const before = (await (await get(BOB_KEY, '', 'acct-bob'))?.json()) as RecordingListing;
		expect(before).toMatchObject({ owner: true, all: false, lines: [{ id: TOWN_LINE }] });
		expect(before.timeline).toBeUndefined();
		expect((await get(BOB_KEY, `/lines/${PRIVATE_LINE}`, 'acct-bob'))?.status).toBe(404);
		expect((await get(BOB_KEY, '/timeline', 'acct-bob'))?.status).toBe(404);

		files.set(endedKey(ID), { body: JSON.stringify({ endedAt: now }) });
		const after = (await (await get(BOB_KEY, '', 'acct-bob'))?.json()) as RecordingListing;
		expect(after).toMatchObject({ owner: true, all: true, endedAt: now, timeline: true });
		expect(after.lines.map((line) => line.id).sort()).toEqual([PRIVATE_LINE, TOWN_LINE]);
		expect(after.bytes).toBeGreaterThan(0);
		expect((await get(BOB_KEY, `/lines/${PRIVATE_LINE}`, 'acct-bob'))?.status).toBe(200);
		expect((await get(BOB_KEY, '/timeline', 'acct-bob'))?.status).toBe(200);
	});

	it('opens it to an owner who was never in the call, and to nobody with only a key', async () => {
		const { files, get } = await recordingWith([], { ownerAccount: 'acct-pro' });
		addLines(files);
		files.set(endedKey(ID), { body: JSON.stringify({ endedAt: now }) });
		const owner = (await (await get(undefined, '', 'acct-pro'))?.json()) as RecordingListing;
		expect(owner.lines).toHaveLength(2);
		expect((await get(undefined, `/lines/${PRIVATE_LINE}`, 'acct-pro'))?.status).toBe(200);
		// Bob's key alone, or signed in as someone else, is only Bob.
		const bob = (await (await get(BOB_KEY, '', 'acct-other'))?.json()) as RecordingListing;
		expect(bob).toMatchObject({ lines: [{ id: TOWN_LINE }] });
		expect(bob.owner).toBeUndefined();
		expect((await get(BOB_KEY, `/lines/${PRIVATE_LINE}`))?.status).toBe(404);
		expect((await get(undefined, '', 'acct-other'))?.status).toBe(404);
		expect((await get(undefined))?.status).toBe(404);
	});
});

describe('a Storyteller who handed the game over', () => {
	const OLD_KEY = 'd'.repeat(64);
	const NEW_KEY = 'e'.repeat(64);
	const handedAt = Date.now() - 20_000;

	/** A line the Storyteller heard before the handover and one after. */
	async function handedOver() {
		const made = await recordingWith([]);
		const people = JSON.parse(made.files.get(peopleKey(ID))?.body as string) as RecordingPeople;
		const oldHash = await keyHash(OLD_KEY);
		const newHash = await keyHash(NEW_KEY);
		people.keys[oldHash] = STORYTELLER;
		people.keys[newHash] = STORYTELLER;
		people.spans = { [oldHash]: { until: handedAt }, [newHash]: { from: handedAt } };
		made.files.set(peopleKey(ID), { body: JSON.stringify(people) });
		const line = (id: string, at: number) =>
			made.files.set(lineKey(ID, id), {
				body: 'opus',
				meta: lineMetadata({
					id,
					speaker: 'ann',
					startedAt: at,
					endedAt: at + 500,
					readers: ['ann', STORYTELLER]
				})
			});
		line(PRIVATE_LINE, handedAt - 5_000);
		line(TOWN_LINE, handedAt + 5_000);
		return made;
	}

	it('keeps what they heard before, and the new one has only what came after', async () => {
		const { get } = await handedOver();
		const old = (await (await get(OLD_KEY))?.json()) as RecordingListing;
		expect(old.lines.map((line) => line.id)).toEqual([PRIVATE_LINE]);
		const next = (await (await get(NEW_KEY))?.json()) as RecordingListing;
		expect(next.lines.map((line) => line.id)).toEqual([TOWN_LINE]);
		expect((await get(NEW_KEY, `/lines/${PRIVATE_LINE}`))?.status).toBe(404);
	});

	it('no longer adds clips or the timeline with the old key', async () => {
		const { files, env } = await handedOver();
		files.set(camerasKey(ID), { body: JSON.stringify([STORYTELLER]) });
		const url = new URL(`https://x/api/recordings/${ID}/cameras/${Date.now() - 1_000}`);
		const clip = new Request(url, {
			method: 'PUT',
			body: 'x',
			headers: {
				[LISTEN_KEY_HEADER]: OLD_KEY,
				[CLIP_ENDED_HEADER]: String(Date.now()),
				'Content-Type': 'video/webm'
			}
		});
		expect((await handleRecordings(clip, env, url))?.status).toBe(403);
		const timelineUrl = new URL(`https://x/api/recordings/${ID}/timeline`);
		const put = new Request(timelineUrl, {
			method: 'PUT',
			body: '[]',
			headers: { [LISTEN_KEY_HEADER]: OLD_KEY }
		});
		expect((await handleRecordings(put, env, timelineUrl))?.status).toBe(404);
	});

	it('takes the new Storyteller’s timeline only in its allow-listed shape, never a note', async () => {
		const { files, env } = await handedOver();
		const url = new URL(`https://x/api/recordings/${ID}/timeline`);
		const put = (timeline: unknown) =>
			handleRecordings(
				new Request(url, {
					method: 'PUT',
					body: JSON.stringify(timeline),
					headers: { [LISTEN_KEY_HEADER]: NEW_KEY }
				}),
				env,
				url
			);
		const note = { type: 'SeatNoteSaved', seatId: 'a', note: { noteId: 'n', text: 'secret' } };
		const raw = {
			format: TIMELINE_FORMAT,
			entries: [{ at: 1, command: 'SetSeatNote', events: [note] }]
		};
		expect((await put(raw))?.status).toBe(400);
		expect(files.has(timelineKey(ID))).toBe(false);
		const timeline = buildTimeline([{ at: 1, command: 'Dusk', events: [] }]);
		expect((await put(timeline))?.status).toBe(200);
		expect(files.has(timelineKey(ID))).toBe(true);
	});
});

describe("a Pro member's own recordings, on any device", () => {
	const owner = { ownerAccount: 'pro-account' };
	const ask = (env: RecordEnv & AccountEnv, path: string, account?: string, method = 'GET') => {
		const url = new URL(`https://x/api/recordings/${path}`);
		const headers: Record<string, string> = account ? { Cookie: `account=${account}` } : {};
		return handleRecordings(new Request(url, { method, headers }), env, url);
	};

	it('lists them only for a request signed in as the owner, naming no account', async () => {
		const { files, env } = await recordingWith([], owner);
		files.set(ownedKey('pro-account', ID), { body: '' });
		const mine = await ask(env, 'mine', 'pro-account');
		const body = (await mine?.json()) as { recordings: { id: string; startedAt: number }[] };
		expect(body.recordings.map((recording) => recording.id)).toEqual([ID]);
		expect(JSON.stringify(body)).not.toContain('pro-account');
		expect((await ask(env, 'mine', 'someone-else'))?.status).toBe(200);
		expect(await (await ask(env, 'mine', 'someone-else'))?.json()).toEqual({ recordings: [] });
		expect((await ask(env, 'mine'))?.status).toBe(404);
	});

	it('deletes the whole recording for its owner once the game has ended, and nobody else', async () => {
		const { files, env } = await recordingWith([], owner);
		addLines(files);
		files.set(ownedKey('pro-account', ID), { body: '' });
		files.set(timelineKey(ID), { body: '{}' });
		expect((await ask(env, ID, 'pro-account', 'DELETE'))?.status).toBe(409);
		files.set(endedKey(ID), { body: JSON.stringify({ endedAt: Date.now() }) });
		expect((await ask(env, ID, 'someone-else', 'DELETE'))?.status).toBe(404);
		expect((await ask(env, ID, 'pro-account', 'DELETE'))?.status).toBe(200);
		expect([...files.keys()]).toEqual([]);
	});

	it('goes, every one of them, when the account is deleted', async () => {
		const { files, env } = await recordingWith([], owner);
		addLines(files);
		files.set(ownedKey('pro-account', ID), { body: '' });
		files.set('rec/other/lines/x.webm', { body: 'someone else’s' });
		await forgetOwned((env as unknown as { RECORDINGS: R2Bucket }).RECORDINGS, 'pro-account');
		expect([...files.keys()]).toEqual(['rec/other/lines/x.webm']);
	});
});

describe('what was recorded of someone signed in, on any device', () => {
	const OLD_KEY = 'd'.repeat(64);
	const NEW_KEY = 'e'.repeat(64);
	const BEFORE = '33333333-3333-3333-3333-333333333333';
	const AFTER = '44444444-4444-4444-4444-444444444444';
	const handedAt = Date.now() - 20_000;
	const signedIn = (env: RecordEnv & AccountEnv, path: string, account: string, method = 'GET') => {
		const url = new URL(`https://x/api/recordings/${path}`);
		const headers = { Cookie: `account=${account}` };
		return handleRecordings(new Request(url, { method, headers }), env, url);
	};

	/**
	 * Ann was recorded with her key, signed in as ann-account. The Storyteller handed over: the old
	 * one (old-st) said a line before, the new one (new-st) a line after.
	 */
	async function recorded() {
		const made = await recordingWith([]);
		addLines(made.files);
		const people = JSON.parse(made.files.get(peopleKey(ID))?.body as string) as RecordingPeople;
		const [oldHash, newHash] = [await keyHash(OLD_KEY), await keyHash(NEW_KEY)];
		people.keys[oldHash] = STORYTELLER;
		people.keys[newHash] = STORYTELLER;
		people.spans = { [oldHash]: { until: handedAt }, [newHash]: { from: handedAt } };
		made.files.set(peopleKey(ID), { body: JSON.stringify(people) });
		for (const [id, at] of [
			[BEFORE, handedAt - 5_000],
			[AFTER, handedAt + 5_000]
		] as const)
			made.files.set(lineKey(ID, id), {
				body: 'opus',
				meta: lineMetadata({
					id,
					speaker: STORYTELLER,
					startedAt: at,
					endedAt: at + 500,
					readers: [STORYTELLER]
				})
			});
		const index = async (account: string, key: string) =>
			made.files.set(recordedKey(account, ID, await keyHash(key)), { body: '' });
		await index('ann-account', ANN_KEY);
		await index('old-st', OLD_KEY);
		await index('new-st', NEW_KEY);
		return made;
	}

	it('lists it and plays what they heard, with no key, and names no account', async () => {
		const { env } = await recorded();
		const listed = await (await signedIn(env, 'mine', 'ann-account'))?.json();
		expect(listed).toEqual({ recordings: [{ id: ID, startedAt: expect.any(Number) }] });
		const listing = (await (await signedIn(env, ID, 'ann-account'))?.json()) as RecordingListing;
		expect(listing.lines.map((line) => line.id).sort()).toEqual([PRIVATE_LINE, TOWN_LINE]);
		expect(listing.yours).toBe(true);
		expect(JSON.stringify(listing)).not.toContain('account');
		expect((await signedIn(env, `${ID}/lines/${TOWN_LINE}`, 'ann-account'))?.status).toBe(200);
		expect((await signedIn(env, ID, 'nobody'))?.status).toBe(404);
	});

	it("deletes it there, and an old Storyteller's deletion leaves the new one's lines", async () => {
		const { env, files } = await recorded();
		const gone = await signedIn(env, `${ID}/voice`, 'old-st', 'DELETE');
		expect(await gone?.json()).toEqual({ deleted: 1 });
		expect(files.has(lineKey(ID, BEFORE))).toBe(false);
		expect(files.has(lineKey(ID, AFTER))).toBe(true);
		await signedIn(env, `${ID}/voice`, 'ann-account', 'DELETE');
		expect(files.has(lineKey(ID, TOWN_LINE))).toBe(false);
	});

	it('goes when the account is deleted, and a recording deleted already is passed over', async () => {
		const { env, files } = await recorded();
		files.set(recordedKey('ann-account', 'f'.repeat(64), 'x'.repeat(64)), { body: '' });
		const bucket = (env as unknown as { RECORDINGS: R2Bucket }).RECORDINGS;
		await forgetRecorded(bucket, 'new-st');
		expect(files.has(lineKey(ID, AFTER))).toBe(false);
		expect(files.has(lineKey(ID, BEFORE))).toBe(true);
		await forgetRecorded(bucket, 'ann-account');
		expect(files.has(lineKey(ID, TOWN_LINE))).toBe(false);
		expect([...files.keys()].filter((key) => key.startsWith('recorded/'))).toEqual([
			recordedKey('old-st', ID, await keyHash(OLD_KEY))
		]);
	});
});

describe('someone on a device with a key who is signed in too', () => {
	const OLD_KEY = 'd'.repeat(64);
	const handedAt = Date.now() - 20_000;
	const BEFORE = '33333333-3333-3333-3333-333333333333';

	/**
	 * They were the Storyteller, signed in as old-st, handed over and played on as Ann from this
	 * device, which holds Ann's key.
	 */
	async function playedOn() {
		const made = await recordingWith([]);
		addLines(made.files);
		const people = JSON.parse(made.files.get(peopleKey(ID))?.body as string) as RecordingPeople;
		const oldHash = await keyHash(OLD_KEY);
		people.keys[oldHash] = STORYTELLER;
		people.spans = { [oldHash]: { until: handedAt } };
		made.files.set(peopleKey(ID), { body: JSON.stringify(people) });
		made.files.set(lineKey(ID, BEFORE), {
			body: 'opus',
			meta: lineMetadata({
				id: BEFORE,
				speaker: STORYTELLER,
				startedAt: handedAt - 5_000,
				endedAt: handedAt - 4_000,
				readers: [STORYTELLER]
			})
		});
		made.files.set(recordedKey('old-st', ID, oldHash), { body: '' });
		return made;
	}
	const both = (env: RecordEnv & AccountEnv, method = 'GET') => {
		const url = new URL(`https://x/api/recordings/${ID}${method === 'DELETE' ? '/voice' : ''}`);
		const headers = { [LISTEN_KEY_HEADER]: ANN_KEY, Cookie: 'account=old-st' };
		return handleRecordings(new Request(url, { method, headers }), env, url);
	};

	it('lists what the key heard and what the account heard together', async () => {
		const { env } = await playedOn();
		const listing = (await (await both(env))?.json()) as RecordingListing;
		expect(listing.lines.map((line) => line.id).sort()).toEqual(
			[BEFORE, PRIVATE_LINE, TOWN_LINE].sort()
		);
	});

	it('deletes both parts, not only the key’s', async () => {
		const { env, files } = await playedOn();
		expect(await (await both(env, 'DELETE'))?.json()).toEqual({ deleted: 3 });
		expect([...files.keys()].filter((key) => key.includes('/lines/'))).toEqual([]);
	});
});

describe('deleting from a long recording', () => {
	it('reads to the end, past what one listing shows', async () => {
		const { files, get, env } = await recordingWith([]);
		const at = Date.now() - 30_000;
		for (let i = 0; i < 12_000; i++) {
			const id = `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`;
			files.set(lineKey(ID, id), {
				body: 'o',
				meta: lineMetadata({ id, speaker: 'ann', startedAt: at, endedAt: at + 1, readers: ['ann'] })
			});
		}
		const listing = (await (await get(ANN_KEY))?.json()) as RecordingListing;
		expect(listing.lines.length).toBeLessThan(12_000);
		const url = new URL(`https://x/api/recordings/${ID}/voice`);
		const request = new Request(url, {
			method: 'DELETE',
			headers: { [LISTEN_KEY_HEADER]: ANN_KEY }
		});
		expect(await (await handleRecordings(request, env, url))?.json()).toEqual({ deleted: 12_000 });
		expect([...files.keys()].filter((key) => key.includes('/lines/'))).toEqual([]);
	});
});

describe('the rooms that recorded an account', () => {
	it('are found from its index, owned and recorded in, for deleting it mid-game', async () => {
		const { r2, files } = bucket();
		files.set(recordedKey('ann-account', ID, 'x'.repeat(64)), { body: '', meta: { room: 'r1' } });
		files.set(ownedKey('ann-account', 'f'.repeat(64)), { body: '', meta: { room: 'r2' } });
		files.set(ownedKey('bob-account', ID), { body: '', meta: { room: 'r3' } });
		expect((await recordingRooms(r2, 'ann-account')).sort()).toEqual(['r1', 'r2']);
	});
});
