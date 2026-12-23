/**
 * Storytellers' public ratings (Trevor, 2026-12-23; core/feedback/storyteller-rating.ts): a room
 * gives each signed-in Storyteller of an ended game what its players gave them. Only players in
 * a seat and signed in count, so one person can't answer many times over, and nobody rates
 * themselves. The Storyteller's account gets a code made from both accounts, so it knows two
 * answers are one person's, and not whose.
 */
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { voteOf } from '../src/lib/core/feedback/index.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { userStub, type AccountEnv } from './account/objects.ts';

export async function rateStorytellers(
	env: AccountEnv,
	room: RoomState,
	/** Each member's account, by member id. */
	accounts: Readonly<Record<string, string>>,
	storytellers: readonly string[],
	now: number
): Promise<void> {
	const gameId = room.ended?.gameId;
	if (!gameId) return;
	const seated = new Set(room.members.filter((m) => m.seatId).map((m) => m.memberId));
	const given = (room.feedback ?? []).flatMap(({ memberId, feedback }) => {
		const account = seated.has(memberId) ? accounts[memberId] : undefined;
		return account && !storytellers.includes(account) ? [{ account, feedback }] : [];
	});
	if (given.length === 0) return;
	await Promise.all(
		storytellers.map(async (storyteller) => {
			const votes = await Promise.all(
				given.map(async ({ account, feedback }) =>
					voteOf(await sha256Hex(`${storyteller}\n${account}`), feedback)
				)
			);
			await userStub(env, storyteller).addVotes(gameId, votes, now);
		})
	);
}
