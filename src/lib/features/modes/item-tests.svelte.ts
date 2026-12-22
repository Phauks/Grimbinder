/**
 * The tests files of this device's own games, game modes and special rules (M100), by the
 * item's id: Save in the Game designer keeps the draft's tests beside the file it saves, a
 * Workshop download keeps its version's, and Open brings them back. Kept apart from the items
 * themselves, as a Workshop version keeps its tests beside its file, so nothing that plays a
 * game reads them; removing an item removes them. They follow the account with their item
 * (game-files-sync.svelte.ts). The key carries a version; stored data in another format reads
 * as none.
 */
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:item-tests:v1';

/** Tests files by item id. */
export type TestsById = Readonly<Record<string, unknown>>;

const isObject = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

let byId = $state.raw<TestsById>(readParsed(KEY, (raw) => (isObject(raw) ? raw : {})));

/** Account sync's hook (game-files-sync.svelte.ts): told of every change made here. */
let onChange: ((before: TestsById, next: TestsById) => void) | undefined;

function write(next: TestsById, { fromAccount = false } = {}) {
	const before = byId;
	byId = next;
	if (!fromAccount) onChange?.(before, next);
	// Storage blocked: the tests stay for this visit only.
	writeStored(KEY, next);
}

export const itemTests = {
	/** Every item's tests file, by the item's id. */
	get all(): TestsById {
		return byId;
	},
	/** An item's tests file, or undefined when it has none. */
	of(id: string): unknown {
		return Object.hasOwn(byId, id) ? byId[id] : undefined;
	},
	/** Keeps an item's tests file; undefined removes it. */
	set(id: string, tests: unknown) {
		if (tests === undefined && !Object.hasOwn(byId, id)) return;
		const next = { ...byId };
		if (tests === undefined) delete next[id];
		else next[id] = tests;
		write(next);
	},
	/** Shows the account's tests here (account sync); never sent back. */
	show(next: TestsById) {
		write(next, { fromAccount: true });
	},
	/** Account sync follows every change made here. */
	onChange(listener: (before: TestsById, next: TestsById) => void): void {
		onChange = listener;
	}
};
