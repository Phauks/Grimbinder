/**
 * A finished game someone played in, as their History keeps it (Trevor, 2026-12-23) and their
 * account syncs it (a `record` document whose type is `played`). A key for Game history reads
 * a shorter one, which names nobody (`keyedPlayed`; Trevor, 2026-12-26).
 */
import type { GameTold } from '#lib/core/achievements/types.ts';
import type { Alignment, CharacterId, CharacterName, PlayerName } from '#lib/core/data/index.ts';
import type { GameId, SeatId } from '#lib/core/model/index.ts';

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
	/**
	 * Who else was at the table, for win rates with and against them (Trevor, 2026-12-28). The
	 * names are what the room showed everyone; a team is only told by the shared grimoire. A key
	 * never reads them (`keyedPlayed`).
	 */
	others?: PlayedWith[];
}

export interface PlayedWith {
	name: PlayerName;
	/** Their team as the game ended. */
	team?: Alignment;
}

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

/** `GET` with a key: the games its account played in. */
export const PLAYED_API = '/api/account/history';

/** One of them, as a key reads it. */
export interface KeyedPlayed {
	/** The game's ruleset id. */
	game: string;
	script?: string;
	endedAt: number;
	winner?: Alignment;
	reason?: string;
	day?: number;
	team?: Alignment;
	character?: CharacterId;
	characterName?: CharacterName;
}
export interface KeyedPlayedGames {
	games: KeyedPlayed[];
}

/**
 * What a key reads of a played game: never the Storyteller's name, the seat, or the game's id,
 * which its room and recap know it by.
 */
export function keyedPlayed({ me, ...played }: PlayedGame): KeyedPlayed {
	const { game, script, endedAt, winner, reason, day } = played;
	return {
		game,
		...(script === undefined ? {} : { script }),
		endedAt,
		...(winner === undefined ? {} : { winner }),
		...(reason === undefined ? {} : { reason }),
		...(day === undefined ? {} : { day }),
		...(me.alignment === undefined ? {} : { team: me.alignment }),
		...(me.characterId === undefined ? {} : { character: me.characterId }),
		...(me.character === undefined ? {} : { characterName: me.character })
	};
}
