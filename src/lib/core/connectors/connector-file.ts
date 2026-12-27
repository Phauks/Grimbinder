/**
 * A connector someone shares in the Workshop (Trevor, 2026-12-18): another site's list of
 * scripts, added to Search's sources. Only data: a link to a JSON list, which our server
 * fetches for the app within fixed limits (`worker/workshop-connector.ts`), never code to run.
 * Every script it brings back is read by the app's own script checks before it is listed.
 */
import { bloodstarScript, isBloodstarSave } from '#lib/core/data/bloodstar-save.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { BRAND } from '#lib/core/brand.ts';
import {
	entryPage,
	readConnectorFields,
	readConnectorSearch,
	type ConnectorFields,
	type ConnectorSearch
} from './connector-search.ts';
import {
	listedId,
	namesInId,
	pageOfId,
	readCharacters,
	readConnectorOpen
} from './connector-open.ts';
import { readConnectorVersionsPart, type ConnectorVersions } from './connector-versions.ts';

export interface ConnectorFile {
	id: string;
	name: string;
	/** What it reads: a list of scripts, for now. */
	reads: 'scripts';
	/** The https link to the list, or to the site's search. */
	url: string;
	/** Where the list keeps each thing, when it names its fields its own way. */
	fields?: ConnectorFields;
	/** Set for a site searched page by page, rather than read as one list. */
	search?: ConnectorSearch;
	/** Where the site keeps a script's other versions. */
	versions?: ConnectorVersions;
	/** The address one script is loaded from when opened, for a list that only names them. */
	open?: string;
	/** The site's former host, whose links people still have: they open as its own do. */
	formerly?: string;
}

/** One script a connector's list holds, before the app's script checks read it. */
export interface ConnectorScript {
	name: string;
	author: string;
	/** The script's JSON, as a script file holds it. */
	json: unknown[];
	/** A page about the script on the site, when the list names one. */
	page?: string;
	version?: string;
	/** Its votes on the site, and its number there. */
	likes?: number;
	number?: number;
	type?: 'Full' | 'Teensyville';
}

/** One script as listed: whole, or only named, to be loaded when it is opened. */
export interface ConnectorEntry extends Omit<ConnectorScript, 'json'> {
	json?: unknown[];
	/** Its id on the site, for one loaded through `open`. */
	id?: string;
	/** Its characters' ids, when the list says. */
	characters?: string[];
}

/** What one answer from the site held. */
export interface ConnectorPage {
	scripts: ConnectorEntry[];
	/** How many match in all, when the site says. */
	count?: number;
	/** Whether the site has another page of them. */
	hasMore: boolean;
}

/** What our server answers for a connector: the scripts it held, and which version read them. */
export interface ConnectorList extends ConnectorPage {
	version: number;
}

export const MAX_CONNECTOR_NAME = 60;
export const MAX_CONNECTOR_URL = 500;
/** The most scripts one list may hold; a longer one is cut there. */
export const MAX_CONNECTOR_SCRIPTS = 500;
/** The most a list that only names its scripts may hold. */
export const MAX_CONNECTOR_NAMED = 10_000;
/** The largest list our server reads, in bytes. */
export const MAX_CONNECTOR_BYTES = 2_000_000;
/** The largest page of a search it reads: 50 whole scripts, homebrew abilities included. */
export const MAX_CONNECTOR_PAGE_BYTES = 6_000_000;

/** A site's name alone, without `www.`: no link, path or number. */
const HOST = /^(?=.{4,100}$)(?!www\.)(?:[a-z0-9-]+\.)+[a-z]{2,}$/;

/** Hosts a connector may not reach: our own, and numbers in place of a name. */
function refusedHost(host: string): boolean {
	const own = BRAND.domain.toLowerCase();
	return (
		host === own ||
		host.endsWith(`.${own}`) ||
		host === 'localhost' ||
		host.endsWith('.localhost') ||
		/^[\d.]+$/.test(host) ||
		host.startsWith('[') ||
		!host.includes('.')
	);
}

/** The link cleaned up, when a connector may fetch it: https, the usual port, a named host. */
export function connectorUrl(raw: unknown): string | undefined {
	if (typeof raw !== 'string' || raw.length > MAX_CONNECTOR_URL) return undefined;
	let url: URL;
	try {
		url = new URL(raw.trim());
	} catch {
		return undefined;
	}
	if (url.protocol !== 'https:' || url.port !== '' || url.username || url.password) {
		return undefined;
	}
	if (refusedHost(url.hostname.toLowerCase())) return undefined;
	url.hash = '';
	return url.href;
}

/** A shared connector file, cleaned up, or what is wrong with it. */
export function readConnectorFile(
	raw: unknown
): { ok: true; file: ConnectorFile } | { ok: false; where: string; problem: string } {
	if (!isObject(raw)) return { ok: false, where: '(file)', problem: 'a connector is an object' };
	if (typeof raw.id !== 'string' || raw.id === '') {
		return { ok: false, where: 'id', problem: 'must be text' };
	}
	const name = typeof raw.name === 'string' ? raw.name.trim() : '';
	if (!name || name.length > MAX_CONNECTOR_NAME) {
		return { ok: false, where: 'name', problem: `must be 1 to ${MAX_CONNECTOR_NAME} characters` };
	}
	if (raw.reads !== 'scripts') return { ok: false, where: 'reads', problem: 'must be "scripts"' };
	const url = connectorUrl(raw.url);
	if (!url) {
		return { ok: false, where: 'url', problem: 'must be an https link to another site' };
	}
	const file: ConnectorFile = { id: raw.id, name, reads: 'scripts', url };
	if (raw.fields !== undefined) {
		const fields = readConnectorFields(raw.fields);
		if (!fields.ok) return fields;
		file.fields = fields.value;
	}
	if (raw.search !== undefined) {
		const search = readConnectorSearch(raw.search);
		if (!search.ok) return search;
		file.search = search.value;
	}
	if (raw.versions !== undefined) {
		const versions = readConnectorVersionsPart(raw.versions, url, file.fields);
		if (!versions.ok) return versions;
		file.versions = versions.value;
	}
	if (raw.open !== undefined) {
		const open = readConnectorOpen(raw.open, url);
		if (!open) {
			const { hostname } = new URL(url);
			return {
				ok: false,
				where: 'open',
				problem: `must be an https link to ${hostname} with {id} in it`
			};
		}
		if (!file.fields?.id) {
			return { ok: false, where: 'open', problem: 'needs fields.id' };
		}
		file.open = open;
	}
	if (raw.formerly !== undefined) {
		if (typeof raw.formerly !== 'string' || !HOST.test(raw.formerly)) {
			return { ok: false, where: 'formerly', problem: 'must be a site’s name, like old.example' };
		}
		file.formerly = raw.formerly;
	}
	return { ok: true, file };
}

function line(value: unknown, max: number): string {
	return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** A script's own name and author, from its `_meta` entry. */
function metaOf(json: readonly unknown[]): { name: string; author: string } {
	const meta = json.find((entry) => isObject(entry) && entry.id === '_meta');
	return isObject(meta)
		? { name: line(meta.name, 120), author: line(meta.author, 120) }
		: { name: '', author: '' };
}

const whole = (value: unknown): number | undefined =>
	Number.isSafeInteger(value) ? (value as number) : undefined;

/** What the site says of a script beside its JSON, under the names `fields` gives. */
function extras(entry: Record<string, unknown>, fields: ConnectorFields): Partial<ConnectorScript> {
	const at = (name: string | undefined) => (name ? entry[name] : undefined);
	const version = line(at(fields.version), 32);
	const likes = whole(at(fields.likes));
	const number = whole(at(fields.number));
	const type = at(fields.type);
	const page = connectorUrl(entryPage(fields.page, entry));
	return {
		...(page ? { page } : {}),
		...(version ? { version } : {}),
		...(likes === undefined ? {} : { likes }),
		...(number === undefined ? {} : { number }),
		...(type === 'Full' || type === 'Teensyville' ? { type } : {})
	};
}

/**
 * One script as a site's answer holds it: its JSON alone, or an object with the script under
 * `script` (or `json` or `content`, or `fields.script`) beside its `name`, `author` and `page`.
 * Undefined for anything else.
 */
export function readConnectorScript(
	entry: unknown,
	fields: ConnectorFields = {}
): ConnectorScript | undefined {
	const own = isObject(entry) && !Array.isArray(entry) ? entry : {};
	// A site may send a Bloodstar save, which holds more than its script file does.
	const sent = isBloodstarSave(entry) ? bloodstarScript(entry).script : entry;
	const json = Array.isArray(sent)
		? sent
		: (fields.script ? [own[fields.script]] : [own.script, own.json, own.content]).find(
				Array.isArray
			);
	if (!json || json.length === 0) return undefined;
	const meta = metaOf(json);
	return {
		name: line(own[fields.name ?? 'name'], 120) || meta.name,
		author: line(own[fields.author ?? 'author'], 120) || meta.author,
		json,
		...extras(own, fields)
	};
}

/**
 * One script a list only names, to be loaded from `open`. The list may hold objects, or lists
 * whose fields are places in them ("0" the first).
 */
function readNamedScript(
	raw: unknown,
	fields: ConnectorFields,
	open: string
): ConnectorEntry | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const entry = raw as Record<string, unknown>;
	const id = listedId(entry[fields.id ?? 'id'], open);
	if (!id) return undefined;
	const names = namesInId(id);
	const characters = fields.characters ? readCharacters(entry[fields.characters]) : undefined;
	const page = connectorUrl(pageOfId(fields, id));
	return {
		name: line(entry[fields.name ?? 'name'], 120) || names.name,
		author: line(entry[fields.author ?? 'author'], 120) || names.author,
		...extras(entry, fields),
		...(page ? { page } : {}),
		...(characters ? { characters } : {}),
		id
	};
}

/**
 * What one answer from the site holds. The list is an array, or an object whose `scripts` (or
 * `fields.list`) is one; what isn't a script in it is passed over.
 */
export function readConnectorPage(
	raw: unknown,
	fields: ConnectorFields = {},
	open?: string
): ConnectorPage {
	const top = isObject(raw) && !Array.isArray(raw) ? raw : {};
	const held = top[fields.list ?? 'scripts'];
	const list = Array.isArray(raw) ? raw : Array.isArray(held) ? held : [];
	const scripts: ConnectorEntry[] = [];
	const most = open ? MAX_CONNECTOR_NAMED : MAX_CONNECTOR_SCRIPTS;
	for (const entry of list) {
		if (scripts.length >= most) break;
		const script = open ? readNamedScript(entry, fields, open) : readConnectorScript(entry, fields);
		if (script) scripts.push(script);
	}
	const count = fields.count ? whole(top[fields.count]) : undefined;
	return {
		scripts,
		...(count === undefined ? {} : { count }),
		// A site that doesn't say is asked again until a page comes back empty.
		hasMore: fields.next ? !!top[fields.next] : list.length > 0
	};
}
