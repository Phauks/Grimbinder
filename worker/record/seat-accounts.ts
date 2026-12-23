/**
 * Whose account a person's place in the call is signed in to now (room-record.ts): a listen key
 * belongs to the account it was made for, so someone else signing in on the same device, or
 * signing out, never inherits it (GDPR review, 2026-12-23).
 */
import { STORYTELLER } from '../../src/lib/core/sync/room-voice.ts';
import { socketAccount } from '../room-accounts.ts';
import type { Attachment } from '../room-sockets.ts';

/** No account: someone who isn't signed in. */
export const NO_ACCOUNT = '';

/** The account on a socket, or NO_ACCOUNT. */
export const accountOn = (ctx: DurableObjectState, ws: WebSocket): string =>
	socketAccount(ctx, ws) ?? NO_ACCOUNT;

/** The accounts on `speaker`'s open sockets in the call. */
export function seatAccounts(ctx: DurableObjectState, speaker: string): Set<string> {
	const found = new Set<string>();
	for (const ws of ctx.getWebSockets()) {
		const who = ws.deserializeAttachment() as Attachment | null;
		if ((who?.role !== 'host' && who?.role !== 'player') || !who.voice) continue;
		const of = who.role === 'host' ? STORYTELLER : who.memberId;
		if (of === speaker && ws.readyState === WebSocket.OPEN) found.add(accountOn(ctx, ws));
	}
	return found;
}

/**
 * The people whose key was made for an account none of their sockets is signed in to now: the
 * person on that place changed. One with no open socket left is passed over: they just left.
 */
export function changedSeats(
	ctx: DurableObjectState,
	speakers: readonly string[],
	accounts: Readonly<Record<string, string>>
): string[] {
	return [...new Set(speakers)].filter((speaker) => {
		const made = accounts[speaker];
		if (made === undefined) return false;
		const now = seatAccounts(ctx, speaker);
		return now.size > 0 && !now.has(made);
	});
}
