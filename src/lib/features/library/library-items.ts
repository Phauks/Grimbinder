/**
 * What the Library holds, like files in a file manager (Trevor, 2026-10-18: "designate files
 * as scripts, characters, or character collections"), game modes and special rules
 * (Trevor, 2026-11-01), games made in the Game designer (2026-12-22), character art packs (Trevor, 2026-12-17), achievements sets, laurels,
 * info token sets, sound packs, backgrounds, connectors (2026-12-18) and themes (2026-12-22). Every item has a kind and a key; its
 * folder and tags live in the labels (library-labels.ts) under that key, whatever its kind.
 */
import { foldForSearch } from '#lib/core/text/fold.ts';
import { folderAndDescendants, labelsFor, type LibraryLabels } from './library-labels.ts';

export const ITEM_KINDS = [
	'script',
	'character',
	'collection',
	'bundle',
	'game',
	'mode',
	'rule',
	'art',
	'achievements',
	'laurel',
	'motion',
	'info-tokens',
	'theme',
	'clock',
	'table',
	'dice',
	'sound',
	'data',
	'background',
	'connector',
	'converter'
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
/** The sidebar's kind choice: every kind, or one. */
export type KindFilter = 'all' | ItemKind;

/** A character saved in the Character builder, by its saved id. */
export const characterKey = (savedId: string) => `character:${savedId}`;
/** A character collection, by its id. */
export const collectionKey = (id: string) => `collection:${id}`;
/** A collection of Workshop items (Trevor, 2026-12-18), the user's own or one subscribed to, by id. */
export const bundleKey = (id: string) => `bundle:${id}`;
/** A game made or added on this device, by its id. */
export const gameKey = (id: string) => `game:${id}`;
/** A game mode added on this device (Trevor, 2026-11-01: mode files in the Library), by id. */
export const modeKey = (id: string) => `mode:${id}`;
/** A special rule added on this device, by its id. */
export const ruleKey = (id: string) => `rule:${id}`;
/** A character art pack added on this device (Trevor, 2026-12-17), by its id. */
export const artKey = (id: string) => `art:${id}`;
/** An achievements set added on this device (Trevor, 2026-12-18), by its id. */
export const achievementsKey = (id: string) => `achievements:${id}`;
/** A laurel added on this device (Trevor, 2026-12-18), by its id. */
export const laurelKey = (id: string) => `laurel:${id}`;
/** A laurel motion added on this device (Trevor, 2026-12-24), by its id. */
export const motionKey = (id: string) => `motion:${id}`;
/** An info token set added on this device (Trevor, 2026-12-18), by its id. */
export const cardSetKey = (id: string) => `cards:${id}`;
/** A theme made or added on this device (Trevor, 2026-12-22), by its id. */
export const themeKey = (id: string) => `theme:${id}`;
/** A nomination clock made or added on this device (Trevor, 2026-12-22), by its id. */
export const clockKey = (id: string) => `clock:${id}`;
/** A table kept on this device (plan M254), by its id. */
export const tableKey = (id: string) => `table:${id}`;
/** A dice set made or added on this device (plan M249), by its id. */
export const diceKey = (id: string) => `dice:${id}`;
/** A sound pack made or added on this device (Trevor, 2026-12-18), by its id. */
export const soundKey = (id: string) => `sound:${id}`;
/** A data pack made or added on this device (Trevor, 2026-12-26), by its id. */
export const dataKey = (id: string) => `data:${id}`;
/** A board background added on this device (Trevor, 2026-12-18), by its id. */
export const backgroundKey = (id: string) => `background:${id}`;
/** A connector added from the Workshop (Trevor, 2026-12-18), by the item it came from. */
export const connectorKey = (item: string) => `connector:${item}`;
/** A converter added on this device (Trevor, 2026-12-24), by its id. */
export const converterKey = (id: string) => `converter:${id}`;
/** The Storyteller's own info tokens for one game, as a set they can share, by the game's id. */
export const ownCardsKey = (game: string) => `own-cards:${game}`;

export interface LibraryItem {
	key: string;
	kind: ItemKind;
	name: string;
	/** Lower-cased searchable text. */
	haystack: string;
}

export interface ItemFilter {
	/** The open folder; the top level when none. */
	folder: string | undefined;
	kind: KindFilter;
	/** Items carrying every one of these tags. */
	tags: readonly string[];
	term: string;
}

/**
 * Whether the view lists one folder's own contents (with its folders), as a file manager
 * does, or a search's flat list from the folder and every folder inside it.
 */
export function isBrowsing(filter: ItemFilter): boolean {
	return filter.term.trim() === '' && filter.kind === 'all' && filter.tags.length === 0;
}

/** The items to show for the sidebar's and search's choices. */
export function itemsShown<T extends LibraryItem>(
	items: readonly T[],
	state: LibraryLabels,
	filter: ItemFilter
): T[] {
	if (isBrowsing(filter)) {
		return items.filter((item) => labelsFor(state, item.key).folder === filter.folder);
	}
	const term = foldForSearch(filter.term.trim());
	const inside = filter.folder ? folderAndDescendants(state, filter.folder) : undefined;
	return items.filter((item) => {
		if (filter.kind !== 'all' && item.kind !== filter.kind) return false;
		if (term && !item.haystack.includes(term)) return false;
		const labels = labelsFor(state, item.key);
		if (inside && !(labels.folder && inside.has(labels.folder))) return false;
		return filter.tags.every((tag) => labels.tags.includes(tag));
	});
}

/** How many items and folders sit directly in a folder. */
export function folderSize(
	items: readonly LibraryItem[],
	state: LibraryLabels,
	/** The top level when undefined. */
	folder: string | undefined
): number {
	return (
		state.folders.filter((f) => f.parent === folder).length +
		items.filter((item) => labelsFor(state, item.key).folder === folder).length
	);
}
