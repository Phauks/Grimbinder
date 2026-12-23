/**
 * When each game played without a board (`history/table-games.ts`: the word games, Before Sunup,
 * The Pie Thief, the election games) was last played on this device, while a game of it is still
 * going. Last game and Join game read it, so these games come back as a Storyteller's saved game
 * does (Trevor, 2026-12-18, from the Clocktower-only audit: standalone games had no Last game or
 * resume). Each game's store stamps it beside `keepOnEnd` as its game moves on; a game that ends
 * or is cleared leaves the list. Kept as it is written: another format reads as none.
 */
import { movedGame } from '#lib/core/data/ruleset/moved-games.ts';
import type { TableResult } from '#lib/core/stats/index.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:table-plays:v1';

/** A game still going on this device: its id in New game's Game drop-down. */
export interface TablePlay {
	game: string;
	/** When it last moved on. */
	at: number;
	players: number;
}

function isPlay(raw: unknown): raw is Omit<TablePlay, 'game'> {
	if (typeof raw !== 'object' || raw === null) return false;
	const r = raw as Partial<TablePlay>;
	return typeof r.at === 'number' && typeof r.players === 'number';
}

function read(): Record<string, Omit<TablePlay, 'game'>> {
	const raw = readStored(KEY);
	if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
	return Object.fromEntries(Object.entries(raw).filter(([, play]) => isPlay(play)));
}

/**
 * Every game still going on this device, newest first. One begun while the app still brought its
 * game isn't there: the Workshop's keeps its own.
 */
export function tablePlays(): TablePlay[] {
	return Object.entries(read())
		.filter(([game]) => !movedGame(game))
		.map(([game, play]) => ({ game, ...play }))
		.sort((a, b) => b.at - a.at);
}

/**
 * Stamps a game as played now while it is going, and drops it once it has ended (it has a
 * `result`) or been cleared.
 */
export function stampTablePlay<
	G extends { players?: readonly string[]; names?: readonly string[] }
>(
	game: string,
	next: G | undefined,
	result: (game: G) => TableResult | undefined,
	now: number = Date.now()
): void {
	const plays = read();
	if (next && !result(next)) {
		plays[game] = { at: now, players: (next.players ?? next.names ?? []).length };
	} else if (game in plays) {
		delete plays[game];
	} else return;
	writeStored(KEY, plays);
}
