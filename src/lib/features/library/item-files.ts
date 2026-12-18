/**
 * The file Download saves for a Library item kept in its own store (everything but scripts,
 * whose file is their listing's): a character's script entry, a collection in the Library's
 * collections format, a mode or rule file, or an art pack.
 */
import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';
import { artAt, artItems, artJson } from './art-items.ts';
import { emptyCollections } from './library-collections.ts';
import { characterCollections } from './library-collections.svelte.ts';
import { characterKey, collectionKey } from './library-items.ts';
import { modeAt, modeItems, modeJson } from './mode-items.ts';

export { artAt, modeAt };

/** The game modes, special rules and art packs added on this device, as Library items. */
export const storeItems = () => [...modeItems(), ...artItems()];

/** The file for the item at `key`, or undefined when it isn't one of these (or is gone). */
export function itemJson(key: string): unknown {
	const saved = savedCharacters.list.find((s) => characterKey(s.savedId) === key);
	if (saved) return saved.entry;
	const collection = characterCollections.list.find((c) => collectionKey(c.id) === key);
	if (collection) return { ...emptyCollections(), collections: [collection] };
	const mode = modeAt(key);
	if (mode) return modeJson(mode);
	const pack = artAt(key);
	return pack && artJson(pack);
}
