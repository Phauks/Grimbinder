/**
 * The file Download saves for a Library item kept in its own store (everything but scripts,
 * whose file is their listing's): a character's script entry, a collection in the Library's
 * collections format, a mode or rule file, an art pack or an info token set.
 */
import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';
import { artAt, artItems, artJson } from './art-items.ts';
import { cardSetAt, cardSetItems, cardSetJson } from './card-set-items.ts';
import { emptyCollections } from './library-collections.ts';
import { characterCollections } from './library-collections.svelte.ts';
import { characterKey, collectionKey } from './library-items.ts';
import { modeAt, modeItems, modeJson } from './mode-items.ts';

export { artAt, cardSetAt, modeAt };

/** The item at `key` kept in its own store, by its kind, while it is on this device. */
export type StoredItem =
	| { kind: 'mode'; mode: NonNullable<ReturnType<typeof modeAt>> }
	| { kind: 'art'; pack: NonNullable<ReturnType<typeof artAt>> }
	| { kind: 'cards'; item: NonNullable<ReturnType<typeof cardSetAt>> };

export function storedAt(key: string | undefined): StoredItem | undefined {
	const mode = modeAt(key);
	if (mode) return { kind: 'mode', mode };
	const pack = artAt(key);
	if (pack) return { kind: 'art', pack };
	const item = cardSetAt(key);
	return item && { kind: 'cards', item };
}

/** The game modes, special rules, art packs and info token sets on this device, as Library items. */
export const storeItems = () => [...modeItems(), ...artItems(), ...cardSetItems()];

/** The file for the item at `key`, or undefined when it isn't one of these (or is gone). */
export function itemJson(key: string): unknown {
	const saved = savedCharacters.list.find((s) => characterKey(s.savedId) === key);
	if (saved) return saved.entry;
	const collection = characterCollections.list.find((c) => collectionKey(c.id) === key);
	if (collection) return { ...emptyCollections(), collections: [collection] };
	const mode = modeAt(key);
	if (mode) return modeJson(mode);
	const pack = artAt(key);
	if (pack) return artJson(pack);
	const cards = cardSetAt(key);
	return cards && cardSetJson(cards.set);
}
