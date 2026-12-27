/**
 * Loads the file of the game that comes with the app (`FIRST_GAME`) into the games this device
 * can play. It is fetched, not imported: a browser may keep a failed import for good, and a fetch
 * can be tried again once the connection is back (`characters/game-data.svelte.ts`).
 */
import fileUrl from '#lib/core/data/games/last-orders.game.json?url';
import type { GameFile } from '#lib/core/modes/index.ts';
import { readGameFile } from '#lib/core/modes/kept-files.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import { customGames } from './custom-games.svelte.ts';

let loading: Promise<GameFile> | undefined;

async function read(): Promise<GameFile> {
	const answer = await fetchWithTimeout(fileUrl, { timeoutMs: SLOW_FETCH_TIMEOUT_MS });
	if (!answer.ok) throw new Error(`${fileUrl}: ${answer.status}`);
	const parsed = readGameFile(await answer.json());
	if (!parsed.ok) throw new Error(parsed.issues.join('; '));
	customGames.include(parsed.game as GameFile);
	return parsed.game as GameFile;
}

/** A failed read is not kept: the next call reads again. */
export function loadIncludedGame(): Promise<GameFile> {
	loading ??= read().catch((e: unknown) => {
		loading = undefined;
		throw e;
	});
	return loading;
}

/**
 * The `load` of a page that opens on this game: its file is read before the page shows, so it
 * never shows another game's words first. A failed read shows nothing here, as the page
 * reads it again with its characters.
 */
export const loadWithPage = (): Promise<void> =>
	loadIncludedGame().then(
		() => undefined,
		() => undefined
	);
