/**
 * Loads the file of the game that comes with the app (`FIRST_GAME`) into the games this device
 * can play. Loaded with the official characters (`characters/game-data.svelte.ts`), as it is
 * larger than the rest of Home.
 */
import type { GameFile } from '#lib/core/modes/index.ts';
import { readGameFile } from '#lib/core/modes/kept-files.ts';
import { customGames } from './custom-games.svelte.ts';

let loading: Promise<void> | undefined;

async function read(): Promise<void> {
	const { default: raw } = await import('#lib/core/data/games/last-orders.game.json');
	const parsed = readGameFile(raw);
	if (!parsed.ok) throw new Error(parsed.issues.join('; '));
	customGames.include(parsed.game as GameFile);
}

/** A failed read is not kept: the next call reads again. */
export function loadIncludedGame(): Promise<void> {
	loading ??= read().catch((e: unknown) => {
		loading = undefined;
		throw e;
	});
	return loading;
}

/**
 * The `load` of a page that opens on this game: its file comes with the page's own code, so the
 * page never shows another game's words first. A failed read shows nothing here, as the page
 * reads it again with the official characters.
 */
export const loadWithPage = (): Promise<void> => loadIncludedGame().catch(() => undefined);
