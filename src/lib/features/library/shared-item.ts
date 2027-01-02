/**
 * A Library item as the Workshop has it, from its key: its kind there, its own name and
 * description, and the file Publish sends. The Languages page translates these.
 */
import type { SharedKind } from '#lib/core/modes/shared-kinds.ts';
import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';
import { modeAt } from './item-files.ts';
import { savedIdOf, type CharacterCollection } from './library-collections.ts';
import type { LibraryContents } from './library-contents.svelte.ts';
import type { ItemKind } from './library-items.ts';

/** Each Library kind's own in the Workshop, which has no tables yet. */
const WORKSHOP_KIND: Readonly<Record<Exclude<ItemKind, 'table'>, SharedKind>> = {
	script: 'script',
	character: 'character',
	collection: 'collection',
	bundle: 'bundle',
	game: 'game',
	mode: 'game-mode',
	rule: 'special-rule',
	art: 'art-pack',
	achievements: 'achievements',
	laurel: 'laurel',
	motion: 'laurel-motion',
	'info-tokens': 'info-tokens',
	theme: 'theme',
	clock: 'nomination-clock',
	dice: 'dice-set',
	sound: 'sound-pack',
	data: 'data-pack',
	background: 'background',
	connector: 'connector',
	converter: 'converter'
};

/**
 * A collection as the Workshop keeps it: official characters by id, Character builder ones
 * whole, so whoever downloads it gets them too. Deleted ones are left out.
 */
export const collectionFile = ({ id, name, characters }: CharacterCollection) => ({
	id,
	name,
	characters: characters.flatMap((ref): unknown[] => {
		const savedId = savedIdOf(ref);
		if (savedId === undefined) return [ref];
		const saved = savedCharacters.get(savedId);
		return saved ? [saved.entry] : [];
	})
});

export interface SharedItem {
	kind: SharedKind;
	name: string;
	/** Empty when its file has no description of its own. */
	about: string;
	file: unknown;
	/** The Workshop item it was downloaded as, where its key doesn't tell (a script's). */
	from?: string;
}

/** The item at `key`, or undefined while it isn't in the Library. */
export function sharedItem(key: string, contents: LibraryContents): SharedItem | undefined {
	const found = contents.items.find((item) => item.key === key);
	if (!found || found.kind === 'table') return undefined;
	const { name } = found;
	const kind = WORKSHOP_KIND[found.kind];
	const script = contents.script(key);
	if (script) {
		const { json, source } = script.shareable;
		const from = source.kind === 'workshop' ? source.id : undefined;
		return { kind, name: script.ownName, about: '', file: json, ...(from ? { from } : {}) };
	}
	const collection = contents.collection(key);
	const file = collection ? collectionFile(collection) : contents.file(key);
	const about = modeAt(key)?.about ?? (file as { about?: unknown } | undefined)?.about;
	return { kind, name, about: typeof about === 'string' ? about : '', file };
}
