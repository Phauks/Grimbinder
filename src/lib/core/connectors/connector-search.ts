/**
 * How a connector describes a site's own API (Trevor, 2026-12-24: script sites become Workshop
 * connectors): which field of its answer holds what (`ConnectorFields`), and, for a site searched
 * page by page, which part of the address asks for what (`ConnectorSearch`). Only names and plain
 * text, put into the connector's own link by our server; nothing here is ever run, and no part of
 * it can change which site is asked.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { normaliseScriptQuery, type ScriptQuery } from './script-query.ts';

/** Where a list keeps each thing, for a list that names its fields its own way. */
export interface ConnectorFields {
	/** The list itself, when the answer is an object. */
	list?: string;
	/** How many scripts match in all, on every page. */
	count?: string;
	/** Holds something only while there is another page. */
	next?: string;
	/** On each entry: the script's JSON, its name and its author. */
	script?: string;
	name?: string;
	author?: string;
	/** What the connector's `open` asks for, on a list that doesn't hold the scripts themselves. */
	id?: string;
	/** The ids of its characters, for such a list. */
	characters?: string;
	version?: string;
	/** Its votes, shown as Likes. */
	likes?: string;
	/** Its number on the site. */
	number?: string;
	/** "Full" or "Teensyville". */
	type?: string;
	/** Its page on the site: a field, or an https link with fields in braces. */
	page?: string;
}

/** What Search asks for that isn't words someone typed, each a setting of the site's address. */
const CONNECTOR_CHOICES = [
	'full',
	'teensyville',
	'oneDemon',
	'officialOnly',
	'votes',
	'newest',
	'oldest'
] as const;
export type ConnectorChoice = (typeof CONNECTOR_CHOICES)[number];

/** Which part of the address (a query parameter) asks for what. */
export interface ConnectorSearch {
	/** The page number, from 1. */
	page: string;
	/** The words typed in Search. */
	words: string;
	author?: string;
	/** Character ids every script must have, and must not have, with commas between. */
	include?: string;
	exclude?: string;
	/** What each choice adds to the address. */
	choices?: Partial<Record<ConnectorChoice, Record<string, string>>>;
}

const FIELD_NAMES = [
	'list',
	'count',
	'next',
	'script',
	'name',
	'author',
	'id',
	'characters',
	'version',
	'likes',
	'number',
	'type'
] as const satisfies readonly (keyof ConnectorFields)[];

const PARAM_NAMES = [
	'page',
	'words',
	'author',
	'include',
	'exclude'
] as const satisfies readonly (keyof ConnectorSearch)[];

/** A field or parameter as JSON and addresses name them. */
const NAME = /^[A-Za-z0-9_.-]{1,40}$/;
const MAX_VALUE = 60;
/** What one choice may add to the address. */
const MAX_ADDED = 5;
const MAX_PAGE_LINK = 300;

type Read<T> = { ok: true; value: T } | { ok: false; where: string; problem: string };

const no = (where: string, problem: string) => ({ ok: false, where, problem }) as const;
const A_NAME = 'must be a name of letters, numbers, dots, dashes and underscores';

/** A connector's `fields`, cleaned up. */
export function readConnectorFields(raw: unknown): Read<ConnectorFields> {
	if (!isObject(raw)) return no('fields', 'must be an object');
	const value: ConnectorFields = {};
	for (const key of FIELD_NAMES) {
		const name = raw[key];
		if (name === undefined) continue;
		if (typeof name !== 'string' || !NAME.test(name)) return no(`fields.${key}`, A_NAME);
		value[key] = name;
	}
	if (raw.page !== undefined) {
		const page = raw.page;
		const link = typeof page === 'string' && page.startsWith('https://');
		if (typeof page !== 'string' || !(link ? page.length <= MAX_PAGE_LINK : NAME.test(page))) {
			return no('fields.page', 'must be a field, or an https link with fields in braces');
		}
		value.page = page;
	}
	return { ok: true, value };
}

/** A connector's `search`, cleaned up. */
export function readConnectorSearch(raw: unknown): Read<ConnectorSearch> {
	if (!isObject(raw)) return no('search', 'must be an object');
	const params: Partial<Record<(typeof PARAM_NAMES)[number], string>> = {};
	for (const key of PARAM_NAMES) {
		const name = raw[key];
		if (name === undefined) continue;
		if (typeof name !== 'string' || !NAME.test(name)) return no(`search.${key}`, A_NAME);
		params[key] = name;
	}
	const { page, words, ...rest } = params;
	if (!page) return no('search.page', 'must name what asks for a page');
	if (!words) return no('search.words', 'must name what asks for words');
	const value: ConnectorSearch = { page, words, ...rest };
	if (raw.choices === undefined) return { ok: true, value };
	if (!isObject(raw.choices)) return no('search.choices', 'must be an object');
	const choices: NonNullable<ConnectorSearch['choices']> = {};
	for (const choice of CONNECTOR_CHOICES) {
		const added = raw.choices[choice];
		if (added === undefined) continue;
		const where = `search.choices.${choice}`;
		if (!isObject(added)) return no(where, 'must be an object');
		const entries = Object.entries(added);
		const plain = entries.filter(
			(entry): entry is [string, string] =>
				NAME.test(entry[0]) && typeof entry[1] === 'string' && entry[1].length <= MAX_VALUE
		);
		if (plain.length < entries.length || plain.length === 0 || plain.length > MAX_ADDED) {
			return no(where, `must hold 1 to ${MAX_ADDED} settings, each short text`);
		}
		choices[choice] = Object.fromEntries(plain);
	}
	return { ok: true, value: { ...value, choices } };
}

/** The choices a query makes: its type, its two switches and its order. */
function chosen(query: ScriptQuery): ConnectorChoice[] {
	return [
		...(query.type === 'Full' ? (['full'] as const) : []),
		...(query.type === 'Teensyville' ? (['teensyville'] as const) : []),
		...(query.oneDemon ? (['oneDemon'] as const) : []),
		...(query.officialOnly ? (['officialOnly'] as const) : []),
		query.sort
	];
}

/** The address of one page of a search: the connector's own link, with what is asked added. */
export function connectorSearchUrl(
	link: string,
	search: ConnectorSearch,
	query: ScriptQuery,
	page: number
): string {
	const q = normaliseScriptQuery(query);
	const url = new URL(link);
	const set = (name: string | undefined, value: string) => {
		if (name && value) url.searchParams.set(name, value);
	};
	for (const choice of chosen(q)) {
		for (const [name, value] of Object.entries(search.choices?.[choice] ?? {})) set(name, value);
	}
	set(search.words, q.term);
	set(search.author, q.author);
	set(search.include, q.include.join(','));
	set(search.exclude, q.exclude.join(','));
	set(search.page, String(page));
	return url.href;
}

/** The filters the site can't be asked for, which the app applies to what comes back. */
export function leftToFilter(search: ConnectorSearch, query: ScriptQuery): Partial<ScriptQuery> {
	const can = (choice: ConnectorChoice) => search.choices?.[choice] !== undefined;
	const type = query.type === 'Full' ? 'full' : 'teensyville';
	return {
		...(query.type && !can(type) ? { type: query.type } : {}),
		...(search.author ? {} : { author: query.author }),
		...(search.include ? {} : { include: query.include }),
		...(search.exclude ? {} : { exclude: query.exclude }),
		...(can('oneDemon') ? {} : { oneDemon: query.oneDemon }),
		...(can('officialOnly') ? {} : { officialOnly: query.officialOnly })
	};
}

/** The link to an entry's page: the field's own, or the pattern with its fields filled in. */
export function entryPage(
	pattern: string | undefined,
	entry: Record<string, unknown>
): string | undefined {
	if (!pattern?.startsWith('https://')) {
		const own = entry[pattern ?? 'page'];
		return typeof own === 'string' ? own : undefined;
	}
	let whole = true;
	const link = pattern.replace(/\{([^{}]*)\}/g, (_, name: string) => {
		const value = entry[name];
		if ((typeof value === 'string' && value) || typeof value === 'number') {
			return encodeURIComponent(value);
		}
		whole = false;
		return '';
	});
	return whole ? link : undefined;
}
