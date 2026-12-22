/**
 * What a profile shows, one section per game (mockups-11, Trevor 2026-12-22, option A:
 * "Scripts could be for multiple games. Should be by game"): someone's Workshop items and the
 * scripts only their profile shows, together under the game they are for.
 */
import { ANY_GAME, categoryGame } from './workshop-search.ts';
import type { WorkshopItem } from './workshop.ts';

/** A script on a profile, with the game it plays. */
export interface ProfileScript {
	name: string;
	/** Its share hash. */
	hash: string;
	game: string;
}

export interface ProfileGame {
	/** A game's id, or `ANY_GAME` for the items for no one game. */
	game: string;
	/** Most downloaded first. */
	items: WorkshopItem[];
	/** Those not in the Workshop under the same name, by name. */
	scripts: ProfileScript[];
}

/**
 * The games of `username`'s `items` and `scripts`, by name with Any game last. A script they
 * also published to the Workshop shows once, as its item.
 */
export function profileGames(
	username: string,
	items: readonly WorkshopItem[],
	scripts: readonly ProfileScript[],
	gameName: (game: string) => string
): ProfileGame[] {
	const author = username.toLowerCase();
	const games = new Map<string, ProfileGame>();
	const section = (game: string): ProfileGame => {
		const found = games.get(game) ?? { game, items: [], scripts: [] };
		games.set(game, found);
		return found;
	};
	for (const item of items) {
		if (item.author.toLowerCase() === author) section(categoryGame(item)).items.push(item);
	}
	for (const script of scripts) {
		const published = games
			.get(script.game)
			?.items.some((item) => item.kind === 'script' && item.name === script.name);
		if (!published) section(script.game).scripts.push(script);
	}
	for (const game of games.values()) {
		game.items.sort((a, b) => b.downloads - a.downloads || a.name.localeCompare(b.name));
		game.scripts.sort((a, b) => a.name.localeCompare(b.name));
	}
	return [...games.values()].sort(
		(a, b) =>
			Number(a.game === ANY_GAME) - Number(b.game === ANY_GAME) ||
			gameName(a.game).localeCompare(gameName(b.game))
	);
}
