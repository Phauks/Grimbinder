/**
 * A collection of Workshop items (Trevor, 2026-12-18): games, scripts, modes, rules, connectors
 * and the rest under one name, private to its maker until published. Subscribing downloads
 * everything in it, and what is added to it later. Its kind is `bundle`, as `collection` is a
 * Character Collection. Only data: the items' ids, with the kind and name each had when added.
 *
 * It may also list scripts that live on other sites (Trevor, 2026-12-24: "Link to each script"):
 * each one's name, author and link, never the script, which loads from its site when opened.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { outsideLink } from '#lib/core/text/outside-link.ts';
import { SHARED_KINDS, type SharedKind } from '#lib/core/modes/shared-kinds.ts';
import { isItemId } from './item-id.ts';
import { plainText } from './plain-text.ts';

export interface BundleItem {
	/** The Workshop item's id. */
	id: string;
	kind: SharedKind;
	name: string;
	/** What its collector says about it (Trevor, 2026-12-25), for everyone to read. */
	note?: string;
}

/** A script on another site: only what names it, credits it and finds it. */
export interface BundleScript {
	name: string;
	/** The https address of the script's page, or of its file. */
	link: string;
	/** Left out when nobody knows. */
	author?: string;
	/** What its collector says about it, as an item's. */
	note?: string;
}

export interface BundleFile {
	id: string;
	name: string;
	items: BundleItem[];
	/** Left out when it links to none. */
	scripts?: BundleScript[];
}

/** What a downloaded collection file says it is, so Add knows it from a script. */
export const BUNDLE_KIND = 'bundle';

export const isBundleFile = (json: unknown): boolean => isObject(json) && json.kind === BUNDLE_KIND;

export const MAX_BUNDLE_NAME = 60;
/** The most items one collection may hold. */
export const MAX_BUNDLE_ITEMS = 50;
/** The most scripts on other sites one may list. */
export const MAX_BUNDLE_SCRIPTS = 100;
/** The longest note on an item or a script. */
export const MAX_ITEM_NOTE = 300;
const MAX_LINK = 500;

/** One item as a collection keeps it; a collection never holds another. */
function readItem(raw: unknown): BundleItem | undefined {
	if (!isObject(raw) || !isItemId(raw.id)) return undefined;
	const kind = SHARED_KINDS.find((k) => k === raw.kind);
	const name = plainText(raw.name, MAX_BUNDLE_NAME);
	const note = plainText(raw.note, MAX_ITEM_NOTE);
	return kind && kind !== 'bundle' && name
		? { id: raw.id, kind, name, ...(note ? { note } : {}) }
		: undefined;
}

/** The https address of a script elsewhere, without a sign-in in it; undefined for anything else. */
function readLink(raw: unknown): string | undefined {
	const link = outsideLink(raw);
	if (!link || link.href.length > MAX_LINK) return undefined;
	const { username, password } = new URL(link.href);
	return username || password ? undefined : link.href;
}

function readScript(raw: unknown): BundleScript | undefined {
	if (!isObject(raw)) return undefined;
	const name = plainText(raw.name, MAX_BUNDLE_NAME);
	const link = readLink(raw.link);
	if (!name || !link) return undefined;
	const author = plainText(raw.author, MAX_BUNDLE_NAME);
	const note = plainText(raw.note, MAX_ITEM_NOTE);
	return { name, link, ...(author ? { author } : {}), ...(note ? { note } : {}) };
}

/** The scripts a collection links to, or what is wrong with them. */
function readScripts(
	raw: unknown
): { ok: true; scripts: BundleScript[] } | { ok: false; where: string; problem: string } {
	if (raw === undefined) return { ok: true, scripts: [] };
	if (!Array.isArray(raw) || raw.length > MAX_BUNDLE_SCRIPTS) {
		const problem = `must list up to ${MAX_BUNDLE_SCRIPTS} scripts`;
		return { ok: false, where: 'scripts', problem };
	}
	const read = raw.map(readScript);
	const bad = read.indexOf(undefined);
	if (bad >= 0) {
		return { ok: false, where: `scripts[${bad}]`, problem: 'must have a name and an https link' };
	}
	const scripts = read as BundleScript[];
	if (new Set(scripts.map((script) => script.link)).size !== scripts.length) {
		return { ok: false, where: 'scripts', problem: 'lists a link twice' };
	}
	return { ok: true, scripts };
}

/** A shared collection file, cleaned up, or what is wrong with it. An empty one is still a file. */
export function readBundleFile(
	raw: unknown
): { ok: true; file: BundleFile } | { ok: false; where: string; problem: string } {
	if (!isObject(raw)) return { ok: false, where: '(file)', problem: 'a collection is an object' };
	if (typeof raw.id !== 'string' || raw.id === '') {
		return { ok: false, where: 'id', problem: 'must be text' };
	}
	const name = plainText(raw.name, MAX_BUNDLE_NAME);
	if (!name) {
		return { ok: false, where: 'name', problem: `must be 1 to ${MAX_BUNDLE_NAME} characters` };
	}
	if (!Array.isArray(raw.items) || raw.items.length > MAX_BUNDLE_ITEMS) {
		return { ok: false, where: 'items', problem: `must list up to ${MAX_BUNDLE_ITEMS} items` };
	}
	const items = raw.items.map(readItem);
	const bad = items.indexOf(undefined);
	if (bad >= 0) {
		return { ok: false, where: `items[${bad}]`, problem: 'must be a Workshop item' };
	}
	const read = items as BundleItem[];
	if (new Set(read.map((item) => item.id)).size !== read.length) {
		return { ok: false, where: 'items', problem: 'lists an item twice' };
	}
	const linked = readScripts(raw.scripts);
	if (!linked.ok) return linked;
	const { scripts } = linked;
	return {
		ok: true,
		file: { id: raw.id, name, items: read, ...(scripts.length ? { scripts } : {}) }
	};
}

/** Whether a new version's `needs` are just what the collection holds, in its order. */
export function needsMatchBundle(needs: readonly string[], file: unknown): boolean {
	const read = readBundleFile(file);
	return (
		read.ok &&
		read.file.items.length === needs.length &&
		read.file.items.every((item, i) => item.id === needs[i])
	);
}
