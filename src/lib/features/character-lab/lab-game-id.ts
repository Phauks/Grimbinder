import type { GameId } from '#lib/core/model/index.ts';
import { readParsed } from '#lib/ui/stored.ts';

/** Where the Character Lab's choices are kept on this device. */
export const LAB_KEY = 'grim-games:character-lab:v1';

/** The id of the lab's game among what was stored, if it has one. */
export function parseLabGameId(raw: unknown): GameId | undefined {
	const id = (raw as { gameId?: unknown } | null | undefined)?.gameId;
	return typeof id === 'string' ? (id as GameId) : undefined;
}

/**
 * The lab's own game on this device, kept out of Join game and History. Apart from the lab's
 * store, so the pages that only ask this don't load the game rules the store reads with.
 */
export function labGameId(): GameId | undefined {
	return readParsed(LAB_KEY, parseLabGameId);
}
