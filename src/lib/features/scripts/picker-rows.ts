/**
 * Rows of the script picker's table: one per script, from any source (`script-providers.ts`).
 * Local sources are searched, filtered and sorted here; a site searched page by page does that
 * itself, and its rows arrive ready. Design: 08-script-loading.md §5.6.
 */
import type { ConnectorEntry } from '#lib/core/connectors/connector-file.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import {
	scriptLogo,
	type CharacterType,
	type GameData,
	type LoadedScript
} from '#lib/core/data/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { typeRole } from '#lib/core/data/ruleset/ports.ts';
import { isObject, type Json } from '#lib/core/data/validate.ts';
import type { ScriptEntry } from './site-scripts.ts';
import { scriptCard, looseId } from './script-cards.ts';
import { workshopItemHref, type WorkshopItem } from '#lib/core/workshop/workshop.ts';

export type PickerSource =
	| 'official'
	| 'workshop'
	/** A connector's list from the Library (`library-connectors.svelte.ts`). */
	| 'connector'
	| 'recent'
	| 'profile'
	| 'campaign';

export type ScriptKind = 'Full' | 'Teensyville';

export interface PickerRow {
	/** Unique within the table. */
	key: string;
	name: string;
	/** Empty when the script names no author. */
	author: string;
	source: PickerSource;
	/** The source's own name, for a source the app doesn't name itself (a connector). */
	sourceName?: string;
	/** The script's logo (`scriptLogo`): TPI's for the base three, else the author's link. */
	logo?: string;
	/** A detail under the name, e.g. the Curated section; empty for none. */
	note: string;
	kind: ScriptKind;
	/** How many of its characters the bag deals: Clocktower's Townsfolk, Outsiders, Minions and Demons. */
	characters: number;
	/**
	 * Set when the listing doesn't say which characters the script has (some sites' lists
	 * only name them): Type and Chars show "None" until the script is opened.
	 */
	unsized?: true;
	/** Set when no game here has its characters, so it is converted to be played. */
	unknown?: true;
	/** Every character on the script, for the preview. */
	entries: ScriptEntry[];
	/** Votes ("Likes") on its site. */
	likes?: number;
	/** The script's number on its site, and the version listed. */
	number?: number;
	version?: string;
	/**
	 * The script's own page where it came from (`sourcePage`): never only a site's address.
	 * Undefined for scripts with no page (pasted, from a file).
	 */
	page?: string;
	/** Lower-cased name, author and character names, for search. */
	haystack: string;
}

const PLAYABLE: readonly CharacterType[] = ['townsfolk', 'outsider', 'minion', 'demon'];

/**
 * Teensyville scripts are the small ones built for 5 or 6 players. A script's JSON doesn't
 * say which it is, so we go by size: the official Teensyville scripts have 11 or 12
 * characters, and full scripts at least 20 (our reading of the official Scripts page).
 */
export const TEENSYVILLE_MAX_CHARACTERS = 13;

/**
 * The script's own name, or '' when it has none: the app shows "None" rather than a made-up
 * name (Trevor, 2026-10-16: "do not show custom script").
 */
function scriptTitle(script: LoadedScript): string {
	return script.meta.name?.trim() || '';
}

export function pickerRow(
	script: LoadedScript,
	key: string,
	source: PickerSource,
	note = ''
): PickerRow {
	const ruleset = rulesetOf(script);
	const characters = script.characters.filter((c) => typeRole(ruleset, c.type) === 'dealt').length;
	const author = script.meta.author?.trim() ?? '';
	const logo = scriptLogo(script);
	return {
		key,
		name: scriptTitle(script),
		author,
		source,
		...(logo ? { logo } : {}),
		note,
		kind: characters <= TEENSYVILLE_MAX_CHARACTERS ? 'Teensyville' : 'Full',
		characters,
		entries: script.characters.map((c) => ({ id: c.id, name: c.name, team: c.type })),
		haystack: foldForSearch(
			[script.name, author, ...script.characters.map((c) => c.name)].join('\n')
		)
	};
}

/**
 * A script whose characters no game on this device has: it is still listed, by its own details,
 * so it can be converted, or played once its game is here.
 */
export function unknownRow(
	json: readonly unknown[],
	key: string,
	source: PickerSource,
	note = ''
): PickerRow {
	const meta = json.find((e): e is Json => isObject(e) && e.id === '_meta') ?? {};
	const said = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
	const [name, author] = [said(meta.name), said(meta.author)];
	const entries = json.flatMap((entry): ScriptEntry[] => {
		if (typeof entry === 'string') return [{ id: entry }];
		if (!isObject(entry) || entry === meta || typeof entry.id !== 'string') return [];
		const { id, team } = entry;
		return [{ id, name: said(entry.name) || id, ...(typeof team === 'string' ? { team } : {}) }];
	});
	return {
		key,
		name,
		author,
		source,
		note,
		kind: entries.length <= TEENSYVILLE_MAX_CHARACTERS ? 'Teensyville' : 'Full',
		characters: 0,
		unsized: true,
		unknown: true,
		entries,
		haystack: foldForSearch([name, author, ...entries.map((e) => e.name ?? e.id)].join('\n'))
	};
}

/**
 * A script a connector's list only names: its characters are known when the list gives their ids
 * and the app knows them all. A site may put its own prefix before an official id (`off-imp`).
 */
export function connectorNamedRow(
	connector: { item: string; name: string },
	script: ConnectorEntry,
	key: string,
	data: GameData
): PickerRow {
	const { name, author, page, version, likes, number, type } = script;
	const entries = (script.characters ?? []).map((id) => ({ id: id.replace(/^off-/, '') }));
	const card = scriptCard(entries, data);
	const characters = PLAYABLE.reduce((n, kind) => n + (card.counts[kind] ?? 0), 0);
	const sized = entries.length > 0 && !card.homebrew;
	return {
		key: `connector:${connector.item}:${key}`,
		name,
		author,
		source: 'connector',
		sourceName: connector.name,
		note: '',
		kind: type ?? (sized && characters <= TEENSYVILLE_MAX_CHARACTERS ? 'Teensyville' : 'Full'),
		characters: sized ? characters : 0,
		...(sized ? {} : { unsized: true as const }),
		entries,
		...(page ? { page } : {}),
		...(version ? { version } : {}),
		...(likes === undefined ? {} : { likes }),
		...(number === undefined ? {} : { number }),
		haystack: foldForSearch(
			[name, author, ...card.groups.flatMap((g) => g.characters.map((c) => c.name))].join('\n')
		)
	};
}

/**
 * A Workshop script, from its listing: its characters are only known once it is opened. Teensy
 * by its tag.
 */
export function workshopRow(item: WorkshopItem): PickerRow {
	return {
		key: `workshop:${item.id}`,
		name: item.name,
		author: item.author,
		source: 'workshop',
		note: '',
		kind: item.tags.includes('Teensy') ? 'Teensyville' : 'Full',
		characters: 0,
		unsized: true,
		entries: [],
		page: workshopItemHref(item.id),
		haystack: foldForSearch(`${item.name}\n${item.author}`)
	};
}

/** The search and header filters, applied to rows on the device the way the site applies them. */
export interface RowFilter {
	term: string;
	/** The sources being searched. */
	sources: readonly PickerSource[];
	kind: ScriptKind | '';
	author?: string;
	/** Character ids every row must have / must not have. */
	include?: readonly string[];
	exclude?: readonly string[];
	oneDemon?: boolean;
	officialOnly?: boolean;
}

export function filterRows(
	rows: readonly PickerRow[],
	filter: RowFilter,
	data?: GameData
): PickerRow[] {
	const words = foldForSearch(filter.term).split(/\s+/).filter(Boolean);
	const author = foldForSearch(filter.author?.trim() ?? '');
	const include = (filter.include ?? []).map(looseId);
	const exclude = (filter.exclude ?? []).map(looseId);
	return rows.filter((row) => {
		if (!filter.sources.includes(row.source)) return false;
		if (filter.kind !== '' && (row.unsized || row.kind !== filter.kind)) return false;
		if (!words.every((word) => row.haystack.includes(word))) return false;
		if (author && !foldForSearch(row.author).includes(author)) return false;
		if (include.length > 0 || exclude.length > 0) {
			const ids = new Set(row.entries.map((e) => looseId(e.id)));
			if (!include.every((id) => ids.has(id)) || exclude.some((id) => ids.has(id))) return false;
		}
		if (data && (filter.oneDemon || filter.officialOnly)) {
			const card = scriptCard(row.entries, data);
			if (filter.oneDemon && card.demons.length !== 1) return false;
			if (filter.officialOnly && card.homebrew) return false;
		}
		return true;
	});
}

export type SortColumn = 'name' | 'author' | 'source' | 'kind' | 'characters' | 'likes' | 'number';
export interface RowSort {
	column: SortColumn;
	descending: boolean;
}

const SOURCE_ORDER: readonly PickerSource[] = [
	'official',
	'workshop',
	'connector',
	'recent',
	'profile'
];

function compare(a: PickerRow, b: PickerRow, column: SortColumn): number {
	switch (column) {
		case 'characters':
			return a.characters - b.characters;
		case 'likes':
			return (a.likes ?? 0) - (b.likes ?? 0);
		case 'number':
			return (a.number ?? 0) - (b.number ?? 0);
		case 'source':
			return SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source);
		case 'author':
			// Scripts without an author go last either way round.
			if (!a.author !== !b.author) return a.author ? -1 : 1;
			return a.author.localeCompare(b.author, undefined, { sensitivity: 'base' });
		default:
			return a[column].localeCompare(b[column], undefined, { sensitivity: 'base' });
	}
}

/** Sorted by one column, ties by name; without a sort, rows keep their source order. */
export function sortRows(rows: readonly PickerRow[], sort: RowSort | undefined): PickerRow[] {
	if (!sort) return [...rows];
	const sign = sort.descending ? -1 : 1;
	return [...rows].sort((a, b) => {
		const primary = compare(a, b, sort.column);
		if (primary !== 0) {
			const blankAuthor = sort.column === 'author' && !a.author !== !b.author;
			return blankAuthor ? primary : primary * sign;
		}
		return compare(a, b, 'name');
	});
}

/** A header tap: ascending, then descending, then back to source order. */
export function nextSort(current: RowSort | undefined, column: SortColumn): RowSort | undefined {
	if (current?.column !== column) return { column, descending: false };
	return current.descending ? undefined : { column, descending: true };
}
