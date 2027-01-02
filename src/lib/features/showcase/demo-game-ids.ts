import type { GameId } from '#lib/core/model/index.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

/**
 * Which saved games are the Features page's demo games. Apart from what builds them
 * (`demo-games.ts`), so the lists that leave them out don't load the game engine.
 */
const KEY = 'grim-games:showcase:v1';

export interface DemoGames {
	/** The game under way, on day 2. */
	day: GameId;
	/** The same game played to its end. */
	over: GameId;
	/** The game under way as the first of two towns (plan M246), and the second. */
	towns: GameId;
	secondTown: GameId;
}

function parseDemo(raw: unknown): Partial<DemoGames> {
	const value = (raw ?? {}) as Record<string, unknown>;
	const kept = ['day', 'over', 'towns', 'secondTown'].filter((k) => typeof value[k] === 'string');
	return Object.fromEntries(kept.map((k) => [k, value[k]]));
}

/** The demo games on this device now. */
export function demoGameIds(): GameId[] {
	return Object.values(readParsed(KEY, parseDemo));
}

/** The two that are towns of one game, in order; none of a person's own games is one. */
export function demoTowns(): readonly GameId[] {
	const { towns, secondTown } = readParsed(KEY, parseDemo);
	return towns && secondTown ? [towns, secondTown] : [];
}

export function keepDemoGames(games: DemoGames): void {
	writeStored(KEY, games);
}
