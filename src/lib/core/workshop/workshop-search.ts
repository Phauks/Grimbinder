/**
 * Search's Workshop table (layout A, Trevor 2026-12-17): the listed items narrowed by the typed
 * words and the Kind, Game and Tags drop-downs, then sorted by a column.
 */
import { foldForSearch } from '#lib/core/text/fold.ts';
import { type AiUse, aiUse } from './workshop-ai.ts';
import {
	WORKSHOP_KINDS,
	tagsOf,
	type WorkshopItem,
	type WorkshopKind,
	type WorkshopTag
} from './workshop.ts';

/** The category of items for no one game (a background, a laurel). */
export const ANY_GAME = 'any';

/**
 * What the drop-downs and search box ask for. `game` is a game id, `ANY_GAME` for the items for
 * no one game, or undefined for every item.
 */
export interface WorkshopFilter {
	term: string;
	kind?: WorkshopKind;
	game?: string;
	/** Every tag picked must be on the item. */
	tags: readonly WorkshopTag[];
	/** A character type, as the engine names it, in one game: Characters' Type drop-down. */
	type?: { game: string; type: string };
	/** What the item says about AI. */
	ai?: AiUse;
}

/**
 * The tags Search's Tags drop-down offers: those the listed items of the chosen kind (or any
 * kind) carry, in the kinds' own order, so it never offers a tag that finds nothing.
 */
export function usedTags(items: readonly WorkshopItem[], kind?: WorkshopKind): WorkshopTag[] {
	const kinds = kind ? [kind] : WORKSHOP_KINDS;
	const used = new Set(
		items.filter((item) => !kind || item.kind === kind).flatMap((item) => item.tags)
	);
	const tags = kinds.flatMap((k) => tagsOf(k)).filter((tag) => used.has(tag));
	return [...new Set(tags)];
}

/** The game an item is for: its own id when it is a game, so a game is found under itself. */
export function itemGame(item: WorkshopItem): string | undefined {
	return item.kind === 'game' ? item.id : item.game;
}

/** The game category an item is under: its game, or `ANY_GAME` for an item for no one game. */
export function categoryGame(item: WorkshopItem): string {
	return itemGame(item) ?? ANY_GAME;
}

/**
 * The items that match. Words match the name in every language it is in, author, tags and the game's name (each word
 * anywhere, in any order, ignoring case and accents).
 */
export function filterItems(
	items: readonly WorkshopItem[],
	filter: WorkshopFilter,
	gameName: (game: string | undefined) => string
): WorkshopItem[] {
	const words = foldForSearch(filter.term).split(/\s+/).filter(Boolean);
	return items.filter((item) => {
		if (filter.kind && item.kind !== filter.kind) return false;
		if (filter.game && categoryGame(item) !== filter.game) return false;
		if (!filter.tags.every((tag) => item.tags.includes(tag))) return false;
		if (filter.type && (item.type !== filter.type.type || item.game !== filter.type.game)) {
			return false;
		}
		if (filter.ai && aiUse(item.ai) !== filter.ai) return false;
		if (words.length === 0) return true;
		const haystack = foldForSearch(
			[
				item.name,
				...Object.values(item.languages?.others ?? {}).map(({ name }) => name ?? ''),
				item.author,
				...item.tags,
				gameName(itemGame(item))
			].join('\n')
		);
		return words.every((word) => haystack.includes(word));
	});
}

export type WorkshopSortColumn =
	'name' | 'game' | 'players' | 'downloads' | 'favourites' | 'updated';

export interface WorkshopSort {
	column: WorkshopSortColumn;
	descending: boolean;
}

/** Most downloaded first, as the Workshop lists them. */
export const DEFAULT_SORT: WorkshopSort = { column: 'downloads', descending: true };

/**
 * Tapping a header: a new column starts the way people want it most (numbers and dates
 * biggest or newest first, names and games A to Z), a second tap turns it round, a third goes
 * back to the order the list starts in (undefined).
 */
export function nextWorkshopSort(
	current: WorkshopSort | undefined,
	column: WorkshopSortColumn
): WorkshopSort | undefined {
	const first = column !== 'name' && column !== 'game';
	if (current?.column !== column) return { column, descending: first };
	if (current.descending === first) return { column, descending: !first };
	return undefined;
}

function sortValue(
	item: WorkshopItem,
	column: WorkshopSortColumn,
	gameName: (item: WorkshopItem) => string
): number | string {
	switch (column) {
		case 'name':
			return foldForSearch(item.name);
		case 'game':
			return foldForSearch(gameName(item));
		case 'players':
			// An item for any number of players sorts after every range.
			return item.players ? item.players.min : Number.MAX_SAFE_INTEGER;
		case 'downloads':
			return item.downloads;
		case 'favourites':
			return item.favourites;
		case 'updated':
			return item.updated;
	}
}

/**
 * A sorted copy; ties keep the order they came in (most downloaded first). `gameName` is what
 * the Game column shows, which only the screen knows.
 */
export function sortItems(
	items: readonly WorkshopItem[],
	sort: WorkshopSort,
	gameName: (item: WorkshopItem) => string = () => ''
): WorkshopItem[] {
	const sign = sort.descending ? -1 : 1;
	return items
		.map((item, index) => ({ item, index, value: sortValue(item, sort.column, gameName) }))
		.sort((a, b) => {
			if (a.value === b.value) return a.index - b.index;
			return (a.value < b.value ? -1 : 1) * sign;
		})
		.map(({ item }) => item);
}
