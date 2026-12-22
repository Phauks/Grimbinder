/**
 * The Workshop's categories (Trevor, 2026-12-18, "Game, then kind"): every game the items are
 * for, then the kinds under it, worked out from the items, so authors choose nothing new.
 */
import { ANY_GAME, categoryGame } from './workshop-search.ts';
import { WORKSHOP_KINDS, type WorkshopItem, type WorkshopKind } from './workshop.ts';

/** How many items a category holds, and when one last changed (undefined when it has none). */
export interface CategoryTotal {
	count: number;
	updated?: number;
}

function total(items: readonly WorkshopItem[]): CategoryTotal {
	if (items.length === 0) return { count: 0 };
	return { count: items.length, updated: Math.max(...items.map((item) => item.updated)) };
}

/** Each of these games' totals, by game id; `ANY_GAME` totals the items for no one game. */
export function gameTotals(
	items: readonly WorkshopItem[],
	games: readonly string[]
): Map<string, CategoryTotal> {
	return new Map(
		[...games, ANY_GAME].map((game) => [
			game,
			total(items.filter((item) => categoryGame(item) === game))
		])
	);
}

/** Every kind's total within one game. */
export function kindTotals(
	items: readonly WorkshopItem[],
	game: string
): Map<WorkshopKind, CategoryTotal> {
	const here = items.filter((item) => categoryGame(item) === game);
	return new Map(
		WORKSHOP_KINDS.map((kind) => [kind, total(here.filter((item) => item.kind === kind))])
	);
}
