/**
 * Whether a nomination opens a vote on players' phones. A game in a room with its call on votes
 * there, as its players may not see each other's hands; a game round a table doesn't, until its
 * Storyteller turns it on (Game settings). Such a vote starts from a recorded nomination, so the
 * board's nomination marks show for it whether or not Track nominations is on. A slow game always
 * votes there (plan M198).
 */
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';
import type { GameCall } from '#lib/features/voice/game-call.svelte.ts';

export function phoneVotesOn(gameId: string | undefined, call: GameCall | undefined): boolean {
	const { slow, phoneVotes } = gameSettings.of(gameId);
	return !!roomHost().code && (!!slow || (phoneVotes ?? !!call?.main?.on));
}

export function nominationsTracked(gameId: string | undefined, call: GameCall | undefined) {
	return gameSettings.of(gameId).trackNominations || phoneVotesOn(gameId, call);
}
