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
}

function parseDemo(raw: unknown): Partial<DemoGames> {
	const value = (raw ?? {}) as Record<string, unknown>;
	return {
		...(typeof value.day === 'string' ? { day: value.day } : {}),
		...(typeof value.over === 'string' ? { over: value.over } : {})
	};
}

/** The demo games on this device now. */
export function demoGameIds(): GameId[] {
	const { day, over } = readParsed(KEY, parseDemo);
	return [day, over].filter((id) => id !== undefined);
}

export function keepDemoGames(games: DemoGames): void {
	writeStored(KEY, games);
}
