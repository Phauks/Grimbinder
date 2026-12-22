/**
 * A collection of Workshop items (Trevor, 2026-12-18): games, scripts, modes, rules, connectors
 * and the rest under one name, private to its maker until published. Subscribing downloads
 * everything in it, and what is added to it later. Its kind is `bundle`, as `collection` is a
 * Character Collection. Only data: the items' ids, with the kind and name each had when added.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { SHARED_KINDS, type SharedKind } from '#lib/core/modes/shared-kinds.ts';
import { isItemId } from './item-id.ts';
import { plainText } from './plain-text.ts';

export interface BundleItem {
	/** The Workshop item's id. */
	id: string;
	kind: SharedKind;
	name: string;
}

export interface BundleFile {
	id: string;
	name: string;
	items: BundleItem[];
}

/** What a downloaded collection file says it is, so Add knows it from a script. */
export const BUNDLE_KIND = 'bundle';

export const isBundleFile = (json: unknown): boolean => isObject(json) && json.kind === BUNDLE_KIND;

export const MAX_BUNDLE_NAME = 60;
/** The most items one collection may hold. */
export const MAX_BUNDLE_ITEMS = 50;

/** One item as a collection keeps it; a collection never holds another. */
function readItem(raw: unknown): BundleItem | undefined {
	if (!isObject(raw) || !isItemId(raw.id)) return undefined;
	const kind = SHARED_KINDS.find((k) => k === raw.kind);
	const name = plainText(raw.name, MAX_BUNDLE_NAME);
	return kind && kind !== 'bundle' && name ? { id: raw.id, kind, name } : undefined;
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
	return { ok: true, file: { id: raw.id, name, items: read } };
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
