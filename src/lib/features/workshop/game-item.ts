/**
 * A game's id in its file and its Workshop item's id: the Library, scripts and the rules know a
 * game by the first, and what the Workshop lists for a game names the second, which every
 * account knows whether or not it has the game.
 */
import { currentGameId, movedItem, movedTo } from '#lib/core/data/ruleset/moved-games.ts';
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { gameKey } from '#lib/features/library/library-items.ts';
import { downloads, published } from './workshop-downloads.svelte.ts';

/** The Workshop item of the game with this id; undefined for one not there. */
export function itemOfGame(game: string): string | undefined {
	const id = currentGameId(game);
	const found = Object.entries(downloads.all).find(([, d]) => d.kind === 'game' && d.ref === id);
	return (
		found?.[0] ??
		movedTo(id)?.item ??
		(id === FIRST_GAME.id ? FIRST_GAME.item : published.get(gameKey(id)))
	);
}

/** What the Workshop files this game's items under: its item, or its own id. */
export const workshopGame = (game: string): string => itemOfGame(game) ?? game;

/** The game in the Library that a Workshop item's `game` names, by its file's id. */
export function gameOfItem(game: string): string {
	if (game === FIRST_GAME.item) return FIRST_GAME.id;
	const found = downloads.get(game);
	return found?.kind === 'game' ? found.ref : game;
}

/**
 * One id for a game however it is named: by its Workshop item, by its file, or by the id it had
 * while the app brought it. It is the one the Library and the rules know.
 */
export const gameHere = (game: string): string =>
	currentGameId(movedItem(game)?.id ?? gameOfItem(game));
