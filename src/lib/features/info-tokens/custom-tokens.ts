import { DEFAULT_GAME } from '#lib/core/data/game-characters.ts';
import { readCard, type MadeCard } from '#lib/core/data/info-token-cards.ts';

/**
 * A Storyteller's own card (`MadeCard`), worded for one game: the Info tokens page and a game's
 * sheet list it only for that game (Trevor, 2026-12-18: info tokens per game). A card stored
 * without a game is Blood on the Clocktower's, where every card was before games could choose.
 */
export interface CustomInfoToken extends MadeCard {
	game: string;
}

/**
 * The Storyteller's own info tokens, kept on this device. Versioned, and only the current
 * version is read (no migrations, Trevor 2026-11-10): any other starts empty.
 */
export interface StoredInfoTokens {
	version: 3;
	custom: CustomInfoToken[];
}

function emptyStore(): StoredInfoTokens {
	return { version: 3, custom: [] };
}

/** A game id as stored, or undefined. */
const readGame = (value: unknown): string | undefined =>
	typeof value === 'string' && /^[a-z0-9-]{1,60}$/.test(value) ? value : undefined;

/** Reads what was stored, dropping anything malformed instead of failing. */
export function parseStoredInfoTokens(raw: unknown): StoredInfoTokens {
	if (typeof raw !== 'object' || raw === null) return emptyStore();
	const value = raw as { version?: unknown; custom?: unknown };
	if (value.version !== 3 || !Array.isArray(value.custom)) return emptyStore();
	const custom: CustomInfoToken[] = [];
	for (const item of value.custom) {
		const card = readCard(item);
		if (!card || custom.some((t) => t.id === card.id)) continue;
		const game = readGame((item as { game?: unknown }).game) ?? DEFAULT_GAME;
		custom.push({ ...card, game });
	}
	return { version: 3, custom };
}
