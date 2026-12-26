/**
 * The finished games this person played in, as History's As player lists them (Trevor,
 * 2026-12-23). A small row for each, which follows the signed-in account
 * (`records-sync.svelte.ts`); the story it opens stays on the device that was at the table
 * (`played-games.ts`). On its own so account sync, which every page loads, stays light.
 */
import type { TakenPart } from '#lib/core/achievements/types.ts';
import { isPlayedGame, type PlayedGame } from '#lib/core/protocol/history/played-game.ts';
import { StoredList } from '#lib/ui/stored-list.ts';

/** The game as achievements read it; undefined for one that kept nothing for them. */
export const playedPart = (played: PlayedGame): TakenPart | undefined =>
	played.told && {
		...played.told,
		gameId: played.gameId,
		game: played.game,
		endedAt: played.endedAt,
		winner: played.winner,
		endReason: played.reason,
		days: played.day ?? 0
	};

export const playedGameList = new StoredList('grim-games:played-games:v1', isPlayedGame);
