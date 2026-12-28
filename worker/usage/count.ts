/**
 * Counts what an account uses (book.ts), beside the work it is part of: nobody waits for it, and
 * a number that couldn't be saved is only logged.
 */
import { waitUntil } from 'cloudflare:workers';
import { NO_ACCOUNT, type CountedUse } from '../../src/lib/core/protocol/admin/usage-protocol.ts';
import { directoryStub, emailStub, type AccountEnv } from '../account/objects.ts';
import { gameLedger, type GameLedgerEnv } from '../game-ledger.ts';
import { socketAccount } from '../room-accounts.ts';

const later = (counting: Promise<unknown> | undefined): void =>
	waitUntil(
		Promise.resolve(counting).catch((error: unknown) => console.error('usage', String(error)))
	);

export function countUsage(env: AccountEnv, account: string, kind: CountedUse, amount = 1): void {
	later(directoryStub(env)?.addUsage(account, kind, amount, Date.now()));
}

/** An email went out: counted when its address is an account's. */
export function countEmail(env: AccountEnv, address: string): void {
	later(
		emailStub(env, address)
			.ownerId()
			.then(async (account) => {
				if (account) await directoryStub(env)?.addUsage(account, 'emails', 1, Date.now());
			})
	);
}

const TOGETHER_MS = 10_000;
let codesRefused = 0;

/**
 * One address asked for too many sign-in codes: a sign of someone making accounts by the dozen.
 * Only the whole app's number for the day is kept, with no address and no account. Those of a few
 * seconds are saved together, as a script can ask many times a second.
 */
export function countCodeRefused(env: GameLedgerEnv, wait = TOGETHER_MS): void {
	if (codesRefused++) return;
	later(
		new Promise((resolve) => setTimeout(resolve, wait)).then(() => {
			const times = codesRefused;
			codesRefused = 0;
			return gameLedger(env)?.codesRefused(times, Date.now());
		})
	);
}

/** Set once the room is counted, so it is once however often its Storyteller comes back. */
const COUNTED_KEY = 'usage-counted';

/** Its first Storyteller is here: one more room for their account, or for hosts without one. */
export async function countRoom(
	ctx: DurableObjectState,
	env: AccountEnv,
	ws: WebSocket
): Promise<void> {
	if (await ctx.storage.get(COUNTED_KEY)) return;
	await ctx.storage.put(COUNTED_KEY, true);
	countUsage(env, socketAccount(ctx, ws) ?? NO_ACCOUNT, 'rooms');
}

/** A device in a room of `host`'s got a connection to our call service. */
export function countCall(env: AccountEnv, session: string, host: string | undefined): void {
	later(directoryStub(env)?.noteCall(session, host ?? NO_ACCOUNT, Date.now()));
}
