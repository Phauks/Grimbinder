/**
 * A scheduled game as an API key reads it (Trevor, 2026-12-26: "API for scheduling"). Less than
 * the app's own page gets: a list has counts and no names, a game's page has usernames alone,
 * and neither says who is online or gives the room's code.
 */
import type { PublicPlayers, PublicTag } from '#lib/core/sync/public-games.ts';
import type { ScheduleLocation, ScheduleRepeat, ScheduleRole } from './schedule.ts';

/** One game in a list. */
export interface KeyedGame {
	id: string;
	name: string;
	games: string[];
	at: number;
	seats: number;
	going: number;
	needsHost: boolean;
	/** Its host opened the room. */
	open: boolean;
	role: ScheduleRole;
	/** The key's account posted it. */
	mine: boolean;
	cancelled?: true;
}

export interface KeyedGames {
	games: KeyedGame[];
}

/** One game's page. People without a username are counted in `going` and not named. */
export interface KeyedGamePage extends KeyedGame {
	about: string;
	tags: PublicTag[];
	players: PublicPlayers;
	repeats: ScheduleRepeat;
	location: ScheduleLocation;
	place: string;
	public: boolean;
	/** Codes only for a key that may change the game, which sends them back. */
	groups: { name: string; code?: string }[];
	host: string | null;
	postedBy: string | null;
	people: string[];
	maybe: string[];
	waiting: string[];
	waitingPlace?: number;
}
