/**
 * What the Workshop calls the game an item is for, and that game's character types. Apart from
 * `workshop-text.ts`, which rooms read too, since a game's name needs every game the app has.
 */
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { ANY_GAME } from '#lib/core/workshop/workshop-search.ts';
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
import { knownGameName } from '#lib/features/modes/game-names.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { gameHere, gameOfItem } from './game-item.ts';

/**
 * A game's name: a game the app has, else a Workshop game among `games`, else its id. Empty
 * for none.
 */
export function gameName(game: string | undefined, games: readonly WorkshopItem[]): string {
	if (!game) return '';
	return knownGameName(gameHere(game)) ?? games.find((g) => g.id === game)?.name ?? game;
}

/** A game category's name: its game's, or "Any game" for `ANY_GAME`. */
export function categoryName(game: string, games: readonly WorkshopItem[]): string {
	return game === ANY_GAME ? t('workshop.categories.anyGame') : gameName(game, games);
}

/** The same as a page's title: "Game" until the Workshop game's name is here, never its id. */
export function categoryTitle(game: string, games: readonly WorkshopItem[]): string {
	const name = categoryName(game, games);
	return name === game ? t('workshop.fact.game') : name;
}

/** A character type in its game's own words ("Villager"); the engine's id when unknown. */
export function typeName(game: string | undefined, type: string): string {
	const rule = game ? rulesetById(gameOfItem(game))?.types.find((t) => t.id === type) : undefined;
	return rule?.one ?? type;
}
