import { reportError } from '#lib/features/errors/report.svelte.ts';
import { syncedList } from '#lib/features/account/sync/synced-list.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import {
	addCollection,
	deleteCollection,
	emptyCollections,
	parseCollections,
	renameCollection,
	toggleCharacter,
	type CharacterCollection,
	type Collections
} from './library-collections.ts';

const COLLECTIONS_STORAGE_KEY = 'grim-games:library-collections';

/** What was stored, and whether it may be written (not when a newer build wrote it). */
function read(): { state: Collections; writable: boolean } {
	const state = parseCollections(readStored(COLLECTIONS_STORAGE_KEY) ?? null);
	return state ? { state, writable: true } : { state: emptyCollections(), writable: false };
}

/**
 * A document's body is a one-collection `Collections`, so it is read like what this device
 * stores. A collection changed on two devices is kept twice, this device's copy renamed.
 */
const body = (collection: CharacterCollection): Collections => ({
	...emptyCollections(),
	collections: [collection]
});

/** The user's character collections on this device, saved in localStorage on every change. */
class CollectionStore {
	#stored = read();
	#state = $state.raw<Collections>(this.#stored.state);

	/** Synced with a signed-in account, one document per collection (synced-list.svelte.ts). */
	#sync = syncedList<CharacterCollection>({
		kind: 'collection',
		linkedKey: 'grim-games:library-collections-linked',
		setAsideKey: 'grim-games:library-collections-before-sync',
		docId: (c) => c.id,
		toBody: body,
		// A copy kept from a conflict still holds the first one's id in its body.
		fromBody(raw, id) {
			const read = parseCollections(raw)?.collections[0];
			return read && { ...read, id };
		},
		conflict: {
			copy: (raw) => {
				const read = parseCollections(raw)?.collections[0];
				return read
					? body({ ...read, name: t('account.sync.otherDevice', { name: read.name }) })
					: raw;
			}
		},
		current: () => this.#state.collections,
		show: (collections) => this.#save({ ...this.#state, collections }, { fromAccount: true }),
		aside: (collections) => ({ ...emptyCollections(), collections }),
		writable: () => this.#stored.writable
	});

	get list(): readonly CharacterCollection[] {
		return this.#state.collections;
	}

	get(id: string): CharacterCollection | undefined {
		return this.#state.collections.find((c) => c.id === id);
	}

	#save(next: Collections, { fromAccount = false } = {}): void {
		if (next === this.#state) return;
		const before = this.#state;
		this.#state = next;
		if (!fromAccount) this.#sync.changed(before.collections, next.collections);
		if (!this.#stored.writable) return;
		if (!writeStored(COLLECTIONS_STORAGE_KEY, next)) {
			// Storage full or blocked: works until the page reloads, so say it wasn't saved.
			reportError(new Error('Character collections were not saved on this device'), {
				area: 'library'
			});
		}
	}

	/** Adds a collection; returns its id, or undefined when the name is blank. */
	add(name: string): string | undefined {
		const id = crypto.randomUUID();
		this.#save(addCollection(this.#state, id, name, Date.now()));
		return this.get(id) ? id : undefined;
	}

	rename(id: string, name: string): void {
		this.#save(renameCollection(this.#state, id, name, Date.now()));
	}

	toggle(id: string, ref: string): void {
		this.#save(toggleCharacter(this.#state, id, ref, Date.now()));
	}

	delete(id: string): void {
		this.#save(deleteCollection(this.#state, id));
	}
}

export const characterCollections = new CollectionStore();
