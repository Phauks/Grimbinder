/**
 * Which Workshop items the Library downloaded, and which Library items were published there,
 * apart from the code that downloads and publishes (`workshop-library.svelte.ts`,
 * `workshop-publish.svelte.ts`) so the app can ask, and account sync can follow, without it.
 */
import type { ItemLanguages } from '#lib/core/workshop/languages/item-languages.ts';
import type { WorkshopKind } from '#lib/core/workshop/workshop.ts';
import { SvelteSet } from 'svelte/reactivity';
import { readStored, writeStored } from '#lib/ui/stored.ts';

export const DOWNLOADS_KEY = 'grim-games:workshop:downloads:v1';
/** The beta code entered for an item, by its id: sent with every request about it. */
export const CODES_KEY = 'grim-games:workshop:codes:v1';
export const PUBLISHED_KEY = 'grim-games:workshop:published:v1';
export const STARTED_FROM_KEY = 'grim-games:workshop:started-from:v1';
export const LANGUAGES_KEY = 'grim-games:workshop:languages:v1';

/** One downloaded item: its version and where it went. */
export interface Downloaded {
	kind: WorkshopKind;
	version: number;
	/**
	 * The script's id, the mode's or rule's id, the saved character's, the collection's, the
	 * art pack's, the background's, the achievements set's, the laurel's, the info token set's,
	 * the theme's or the bundle's id.
	 */
	ref: string;
	/**
	 * Kept at this version (Trevor, 2026-12-18: "allow version locking, or just setting to
	 * 'latest'"): Update all leaves it. Unset is Latest.
	 */
	kept?: boolean;
	/** Follows its beta versions (Trevor, 2026-12-22): updates bring the newest beta too. */
	beta?: boolean;
	/** Not everyone may get it, so a room sends its file instead of naming it for a download. */
	limited?: boolean;
}

function readRecord<T>(key: string): Record<string, T> {
	const stored = readStored(key);
	return typeof stored === 'object' && stored !== null && !Array.isArray(stored)
		? (stored as Record<string, T>)
		: {};
}

/** A record kept under one key on this device. */
class StoredRecord<T> {
	#all: Readonly<Record<string, T>>;

	constructor(private readonly key: string) {
		this.#all = $state.raw(readRecord<T>(key));
	}

	get all(): Readonly<Record<string, T>> {
		return this.#all;
	}

	get(id: string): T | undefined {
		return Object.hasOwn(this.#all, id) ? this.#all[id] : undefined;
	}

	set(id: string, value: T): void {
		this.show({ ...this.#all, [id]: value });
	}

	delete(id: string): void {
		this.show(Object.fromEntries(Object.entries(this.#all).filter(([other]) => other !== id)));
	}

	/** Holds exactly these. Storage blocked: they are remembered for this visit only. */
	show(next: Readonly<Record<string, T>>): void {
		this.#all = next;
		writeStored(this.key, next);
	}
}

/**
 * The items just taken out of the Library, while Undo can still put them back: they count as
 * gone, and are deleted once it can't (`library-removal.svelte.ts`).
 */
export const leaving = new SvelteSet<string>();

/** What was downloaded, by Workshop item id. */
export const downloads = new StoredRecord<Downloaded>(DOWNLOADS_KEY);
/** The Workshop item each Library item was published as, by the Library item's key. */
export const published = new StoredRecord<string>(PUBLISHED_KEY);

/**
 * The version of its Workshop item each published Library item was made from, by its key, so
 * Publish knows when someone published a newer one since. A download's is in `downloads`.
 */
export const startedFrom = new StoredRecord<number>(STARTED_FROM_KEY);

/**
 * The languages of each Library item, by the item's key, as its tests are kept beside a game's
 * file: a download brings its version's, the Languages page changes them and Publish sends them.
 */
export const itemLanguages = new StoredRecord<ItemLanguages>(LANGUAGES_KEY);

/** The beta codes this device entered, by Workshop item id. */
export const betaCodes = new StoredRecord<string>(CODES_KEY);

/** Whether the Library ever took a Workshop item. */
export const hasWorkshopDownloads = (): boolean => Object.keys(downloads.all).length > 0;

/** A Library item that was deleted: its words in other languages go with it. */
export function forgetLanguages(key: string): void {
	if (itemLanguages.get(key)) itemLanguages.delete(key);
}

/**
 * An item's edit is kept under another key (a script's is made from its content): its languages
 * go along, each word standing until its original changes. `replaced`: the old item is gone, so
 * the edit is also what Publish makes the next version of.
 */
export function keptUnder(from: string, to: string, replaced: boolean): void {
	if (from === to) return;
	const languages = itemLanguages.get(from);
	if (languages && !itemLanguages.get(to)) itemLanguages.set(to, languages);
	if (!replaced) return;
	forgetLanguages(from);
	const item = published.get(from);
	if (item === undefined) return;
	const version = startedFrom.get(from);
	if (!published.get(to)) {
		published.set(to, item);
		if (version !== undefined) startedFrom.set(to, version);
	}
	published.delete(from);
	if (version !== undefined) startedFrom.delete(from);
}
