import { describe, expect, it, vi } from 'vitest';
import type { AccountEnv } from './account/objects.ts';

const adults = new Set(['acct-adult']);
vi.mock('./account/objects.ts', () => ({
	isAdult: async (_env: unknown, account: string) => {
		if (account === 'acct-down') throw new Error('account server down');
		return adults.has(account);
	}
}));
const { checkedChoice } = await import('./room-record.ts');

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
