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
const { checkedChoice, followRecordGame, recordMessage } = await import('./room-record.ts');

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
		}
	} as unknown as DurableObjectState;
	const files = new Map<string, string>();
	const bucket = {
		// Slow, so a second change would read the state before the first has saved it.
		put: async (key: string, body: string) => {
			await new Promise((r) => setTimeout(r, 5));
			files.set(key, body);
		}
	} as unknown as R2Bucket;
	const env = { ENVIRONMENT: 'preview', RECORDINGS: bucket, ROOM_TRANSCRIBERS: {} };
	return { ctx, env, files };
}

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
