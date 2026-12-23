import { describe, expect, it, vi } from 'vitest';
import type { AccountEnv } from './account/objects.ts';

const adults = new Set(['acct-adult']);
vi.mock('./account/objects.ts', () => ({
	isAdult: async (_env: unknown, account: string) => {
		if (account === 'acct-down') throw new Error('account server down');
		return adults.has(account);
	}
}));
vi.mock('./room-pro.ts', () => ({ proPayer: async () => 'acct-pro' }));
const { checkedChoice, followRecordGame, loadRecord, recordGone, recordMessage, tellRecording } =
	await import('./room-record.ts');

/** A room whose one socket is signed in as `account`, or not signed in. */
function socketOf(account?: string) {
	const ws = {} as WebSocket;
	const ctx = {
		getTags: () => (account ? [`account:${account}`] : [])
	} as unknown as DurableObjectState;
	return { ctx, ws };
}

describe("a person's yes to 18 or over, as the room takes it", () => {
	const yes = { type: 'voice-record-me' as const, voice: true, camera: false, adult: true };
	const env = {} as AccountEnv;

	it('counts for someone signed in whose account says so, or someone with no account', async () => {
		const signedIn = socketOf('acct-adult');
		expect(await checkedChoice(signedIn.ctx, env, signedIn.ws, yes)).toEqual(yes);
		const none = socketOf();
		expect(await checkedChoice(none.ctx, env, none.ws, yes)).toEqual(yes);
	});

	it("doesn't count when the account hasn't said so, or can't be asked", async () => {
		for (const account of ['acct-child', 'acct-down']) {
			const { ctx, ws } = socketOf(account);
			expect(await checkedChoice(ctx, env, ws, yes)).toEqual({ ...yes, adult: false });
		}
	});
});

/** A room's storage and a slow bucket, in memory. */
function roomWithBucket() {
	const stored = new Map<string, unknown>();
	const ctx = {
		storage: {
			get: async (key: string) => stored.get(key),
			put: async (key: string, value: unknown) => void stored.set(key, value)
		},
		// A socket's account, as room-accounts.ts reads it from its tags.
		getTags: (ws: { account?: string }) => (ws.account ? [`account:${ws.account}`] : [])
	} as unknown as DurableObjectState;
	const files = new Map<string, string>();
	const bucket = {
		// Slow, so a second change would read the state before the first has saved it.
		put: async (key: string, body: string) => {
			await new Promise((r) => setTimeout(r, 5));
			files.set(key, body);
		},
		delete: async (key: string) => void files.delete(key),
		list: async ({ prefix }: { prefix: string }) => ({
			objects: [...files]
				.filter(([key]) => key.startsWith(prefix))
				.map(([key, body]) => ({ key, size: sizes.get(key) ?? body.length })),
			truncated: false
		})
	} as unknown as R2Bucket;
	/** A file's size where it stands for one too big to hold here. */
	const sizes = new Map<string, number>();
	const env = { ENVIRONMENT: 'preview', RECORDINGS: bucket, ROOM_TRANSCRIBERS: {} };
	return { ctx, env, files, sizes };
}

describe("a Pro member's recording space", () => {
	const on = { type: 'voice-record' as const, on: true };

	it('lists each recording its owner starts, so their space adds up', async () => {
		const { ctx, env, files } = roomWithBucket();
		await recordMessage(ctx, env, 'storyteller', on);
		const { recording } = await loadRecord(ctx);
		expect(files.has(`owned/acct-pro/${recording?.id}`)).toBe(true);
	});

	it('starts no new recording while their recordings fill it, and says when it was refused', async () => {
		const { ctx, env, files, sizes } = roomWithBucket();
		files.set('owned/acct-pro/old', '');
		files.set('rec/old/lines/a.webm', '');
		sizes.set('rec/old/lines/a.webm', 15_000_000_000);
		vi.useFakeTimers({ now: 5000, toFake: ['Date'] });
		await recordMessage(ctx, env, 'storyteller', on);
		vi.useRealTimers();
		const state = await loadRecord(ctx);
		expect(state.on).toBe(false);
		expect(state.recording).toBeUndefined();
		expect(state.full).toBe(5000);
		// Deleting one makes room: the next press starts it.
		files.delete('rec/old/lines/a.webm');
		await recordMessage(ctx, env, 'storyteller', on);
		const started = await loadRecord(ctx);
		expect(started.on).toBe(true);
		expect(started.full).toBeUndefined();
	});
});

describe('changes to the recording that arrive together', () => {
	it('are taken one after the other, so the bucket ends with both', async () => {
		const { ctx, env, files } = roomWithBucket();
		await recordMessage(ctx, env, 'storyteller', { type: 'voice-record', on: true });
		const yes = { type: 'voice-record-me' as const, voice: true, camera: true, adult: true };
		await Promise.all([recordMessage(ctx, env, 'ann', yes), recordMessage(ctx, env, 'bob', yes)]);
		const filmed = [...files].find(([key]) => key.endsWith('/cameras.json'))?.[1];
		expect(JSON.parse(filmed ?? '[]').sort()).toEqual(['ann', 'bob']);
	});
});

const ended = (files: Map<string, string>) =>
	[...files.keys()].some((key) => key.endsWith('/ended.json'));

describe('the end of a recorded game', () => {
	it("tells the bucket when it ended, which opens the owner's download", async () => {
		const { ctx, env, files } = roomWithBucket();
		await followRecordGame(ctx, env, { gameId: 'g' });
		await recordMessage(ctx, env, 'storyteller', { type: 'voice-record', on: true });
		expect([...files.keys()].some((key) => key.endsWith('/ended.json'))).toBe(false);
		await followRecordGame(ctx, env, { gameId: 'g', ended: { gameId: 'g' } });
		const ended = [...files].find(([key]) => key.endsWith('/ended.json'))?.[1];
		expect(JSON.parse(ended ?? '{}').endedAt).toEqual(expect.any(Number));
	});
});

describe('when a recorded game ends', () => {
	async function recording() {
		const room = roomWithBucket();
		await followRecordGame(room.ctx, room.env, { gameId: 'g' });
		await recordMessage(room.ctx, room.env, 'storyteller', { type: 'voice-record', on: true });
		return room;
	}

	it('closes the download again when Game over is taken back', async () => {
		const { ctx, env, files } = await recording();
		await followRecordGame(ctx, env, { gameId: 'g', ended: { gameId: 'g' } });
		expect(ended(files)).toBe(true);
		await followRecordGame(ctx, env, { gameId: 'g' });
		expect(ended(files)).toBe(false);
		expect((await loadRecord(ctx)).endedAt).toBeUndefined();
	});

	it('ends with another game taking its place, or with the room closing', async () => {
		const next = await recording();
		await followRecordGame(next.ctx, next.env, { gameId: 'h' });
		expect(ended(next.files)).toBe(true);
		const closing = await recording();
		await recordGone(closing.ctx, closing.env);
		expect(ended(closing.files)).toBe(true);
	});
});

describe('a new Storyteller device taking over', () => {
	/** The listen key the room sends the Storyteller's socket now. */
	async function storytellerKey(room: ReturnType<typeof roomWithBucket>) {
		const sent: string[] = [];
		const ws = { readyState: WebSocket.OPEN, send: (text: string) => sent.push(text) };
		const sockets = [{ ws: ws as unknown as WebSocket, speaker: 'storyteller' }];
		await tellRecording(room.ctx, room.env, sockets, [], undefined);
		return (JSON.parse(sent[0]) as { recording?: { key: string } }).recording?.key;
	}
	const people = (files: Map<string, string>) => {
		const file = [...files].find(([key]) => key.endsWith('/people.json'))?.[1];
		return JSON.parse(file ?? '{}') as {
			keys: Record<string, string>;
			spans?: Record<string, { from?: number; until?: number }>;
		};
	};

	it("doesn't carry the yes over, and gives the new one a key for what comes after", async () => {
		const room = roomWithBucket();
		const { ctx, env, files } = room;
		const yes = { type: 'voice-record-me' as const, voice: true, camera: true, adult: true };
		await followRecordGame(ctx, env, { gameId: 'g', hostKeyHash: 'device-a' });
		await recordMessage(ctx, env, 'storyteller', { type: 'voice-record', on: true });
		await recordMessage(ctx, env, 'storyteller', yes);
		const first = await storytellerKey(room);
		expect(first).toBeDefined();

		expect(await followRecordGame(ctx, env, { gameId: 'g', hostKeyHash: 'device-b' })).toBe(true);
		const state = await loadRecord(ctx);
		expect(state.optedIn).toEqual([]);
		expect(state.cameras).toEqual([]);
		const oldHash = Object.keys(people(files).keys)[0];
		expect(people(files).spans?.[oldHash]?.until).toEqual(expect.any(Number));

		const second = await storytellerKey(room);
		expect(second).toBeDefined();
		expect(second).not.toBe(first);
		const spans = people(files).spans ?? {};
		const newHash = Object.keys(people(files).keys).find((hash) => hash !== oldHash) ?? '';
		expect(spans[newHash]?.from).toBe(spans[oldHash]?.until);
	});
});

describe('who was recorded, by account', () => {
	const yes = { type: 'voice-record-me' as const, voice: true, camera: false, adult: true };
	const socket = (account?: string) =>
		({ readyState: WebSocket.OPEN, send: () => {}, account }) as unknown as WebSocket;

	it('notes each signed-in yes once, by key, and nobody without an account or a yes', async () => {
		const { ctx, env, files } = roomWithBucket();
		await recordMessage(ctx, env, 'storyteller', { type: 'voice-record', on: true });
		await recordMessage(ctx, env, 'ann', yes);
		const sockets = [
			{ ws: socket('ann-account'), speaker: 'ann' },
			{ ws: socket(), speaker: 'storyteller' },
			{ ws: socket('bob-account'), speaker: 'bob' }
		];
		await tellRecording(ctx, env, sockets, [], undefined);
		await tellRecording(ctx, env, sockets, [], undefined);
		const indexed = [...files.keys()].filter((key) => key.startsWith('recorded/'));
		const { recording } = await loadRecord(ctx);
		expect(indexed).toEqual([
			expect.stringMatching(`^recorded/ann-account/${recording?.id}/[0-9a-f]{64}$`)
		]);
	});
});
