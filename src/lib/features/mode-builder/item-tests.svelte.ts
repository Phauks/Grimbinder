/**
 * The tests files of this device's own games, modes and special rules (M100), by the item's
 * id: Save in the Game designer keeps the draft's tests beside the file it saves, and Open
 * brings them back. Kept apart from the items themselves, as a Workshop version keeps its
 * tests beside its file, so nothing that plays a game reads them. The key carries a version;
 * stored data in another format reads as none.
 */
import { readParsed, writeStored } from '#lib/ui/stored.ts';

export const ITEM_TESTS_KEY = 'grim-games:item-tests:v1';

const isObject = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

let byId = $state.raw<Record<string, unknown>>(
	readParsed(ITEM_TESTS_KEY, (raw) => (isObject(raw) ? raw : {}))
);

export const itemTests = {
	/** An item's tests file, or undefined when it has none. */
	of(id: string): unknown {
		return Object.hasOwn(byId, id) ? byId[id] : undefined;
	},
	/** Every tests file, by its item's id. */
	get all(): Readonly<Record<string, unknown>> {
		return byId;
	},
	/** Shows the account's tests files (library-items-sync.svelte.ts). */
	show(next: Record<string, unknown>) {
		byId = next;
		writeStored(ITEM_TESTS_KEY, next);
	},
	/** Keeps an item's tests file; undefined removes it. */
	set(id: string, tests: unknown) {
		const next = { ...byId };
		if (tests === undefined) delete next[id];
		else next[id] = tests;
		byId = next;
		// Storage blocked: the tests stay for this visit only.
		writeStored(ITEM_TESTS_KEY, next);
	}
};
