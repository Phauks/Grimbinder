/**
 * The finished games this person played in, as History's As player lists them (Trevor,
 * 2026-12-23). A small row for each, which follows the signed-in account
 * (`records-sync.svelte.ts`); the story it opens stays on the device that was at the table
 * (`played-games.ts`). On its own so account sync, which every page loads, stays light.
 */
import type { GameTold, TakenPart } from '#lib/core/achievements/types.ts';
import type { Alignment, CharacterId, CharacterName } from '#lib/core/data/index.ts';
import type { GameId, SeatId } from '#lib/core/model/index.ts';
import { StoredList } from '#lib/ui/stored-list.ts';

const PLAYED_GAME_VERSION = 1;

export interface PlayedGame {
	playedVersion: typeof PLAYED_GAME_VERSION;
	gameId: GameId;
	/** The game's ruleset id, as in `GameRecord.game`. */
	game: string;
	script?: string;
	/** The script's logo (`scriptLogo`). */
	logo?: string;
	storyteller?: string;
	endedAt: number;
	winner?: Alignment;
	/** How it ended (`EndReason`), as the room says it. */
	reason?: string;
	/** The day it ended on; left out before the first. */
	day?: number;
	me: {
		seatId: SeatId;
		/** The character they saw, or their true one once the grimoire was shared. */
		characterId?: CharacterId;
		/** Its name, for a character that came with the script. */
		character?: CharacterName;
		alignment?: Alignment;
	};
	/**
	 * What achievements ask of the game (Trevor, 2026-12-24): as the town knew it, or the whole
	 * of it once the grimoire was shared. Characters and counts, never anyone's name.
	 */
	told?: GameTold;
}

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

export function isPlayedGame(raw: unknown): raw is PlayedGame {
	if (typeof raw !== 'object' || raw === null) return false;
	const r = raw as Partial<PlayedGame>;
	return (
		r.playedVersion === PLAYED_GAME_VERSION &&
		typeof r.gameId === 'string' &&
		typeof r.game === 'string' &&
		typeof r.endedAt === 'number' &&
		typeof r.me === 'object' &&
		r.me !== null &&
		typeof r.me.seatId === 'string'
	);
}

export const playedGameList = new StoredList('grim-games:played-games:v1', isPlayedGame);
