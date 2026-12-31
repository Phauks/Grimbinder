import type { Game, GameId } from '#lib/core/model/index.ts';
import { openSession, type GameStore } from '#lib/core/engine/index.ts';
import { nameKey } from '#lib/core/sync/room-names.ts';
import { writeStored } from '#lib/ui/stored.ts';

/**
 * New game from inside a game (Game info, Trevor 2026-10-24: "a way to 'Start A New Game'"):
 * the players to seat in the next game, and the game it replaces. Set while Game info's New
 * game sheet is open; the next game created takes it (OpenGame.create), ending or dropping
 * the old one then, so closing the sheet changes nothing. New game's own screen sets one
 * with no game to replace, for its Keep seats (Trevor, 2026-12-13). Device-only.
 */
export interface NextGame {
	/** The game being replaced, from the board's New game: none from New game's own screen. */
	from?: GameId;
	/** True when nothing of it happened yet: it is dropped, not kept in History. */
	drop: boolean;
	/** Player names in seating order; an unnamed seat is undefined. */
	names: (string | undefined)[];
	/** When the sheet opened. */
	at: number;
}

/** Where earlier builds kept the carry; removed so nothing reads a stale one. */
const OLD_KEY = 'grim-games:next-game:v1';
writeStored(OLD_KEY, undefined);

let carried: NextGame | undefined;

/** The players and game to carry from `game` into the next one. */
export function carryFrom(game: Game, drop: boolean, now = Date.now()): NextGame {
	return {
		from: game.gameId,
		drop,
		names: game.seating.map((id) => game.seats[id]?.playerName),
		at: now
	};
}

/**
 * The seats of the Storyteller's last game on this device, ended or not, for New game's own
 * screen (Trevor, 2026-12-13: "retain user seats in case ppl don't move"): undefined when it
 * named no seat, as there is no one to keep.
 */
export async function lastGameSeats(
	games: Pick<GameStore, 'list' | 'load'>,
	skip: (gameId: GameId) => boolean = () => false,
	now = Date.now()
): Promise<NextGame | undefined> {
	const newest = (await games.list()).games.find((g) => !skip(g.gameId));
	const saved = newest && (await games.load(newest.gameId));
	if (!saved) return undefined;
	const { game } = openSession(saved.log);
	const names = game.seating.map((id) => game.seats[id]?.playerName);
	return names.some(Boolean) ? { drop: false, names, at: now } : undefined;
}

/** The names left off, for New game's Keep seats turned off: the seat count stays. */
export function withoutNames(next: NextGame): NextGame {
	return { ...next, names: next.names.map(() => undefined) };
}

/**
 * One name left off, its seat kept: the person running the next game, who played in the last
 * one, has no seat in it (Trevor, 2026-12-28 and 2026-12-31).
 */
export function withoutName(next: NextGame, name: string): NextGame {
	return { ...next, names: next.names.map((n) => (sameName(n, name) ? undefined : n)) };
}

/** Whether two names are one person's, as the room matches them to seats: any case or spacing. */
export function sameName(a = '', b = ''): boolean {
	return nameKey(a) !== '' && nameKey(a) === nameKey(b);
}

export function setNextGame(next: NextGame): void {
	carried = { ...next, names: [...next.names] };
}

export function clearNextGame(): void {
	carried = undefined;
}

/** The carry, while Game info's New game sheet is open. */
export function readNextGame(): NextGame | undefined {
	return carried;
}

/** Reads the carry and clears it, so only one game takes it. */
export function takeNextGame(): NextGame | undefined {
	const next = carried;
	carried = undefined;
	return next;
}

/** Games a New game from Game info has just replaced, so their board lets the new one open. */
const replaced = new Set<GameId>();

export function markReplaced(gameId: GameId): void {
	replaced.add(gameId);
}

/** True once a new game took this game's players: leaving its board then needs no question. */
export function wasReplaced(gameId: GameId): boolean {
	return replaced.has(gameId);
}
