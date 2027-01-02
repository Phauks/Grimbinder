/**
 * The dice sets on this device, as Library items (plan M249). They stay in their own store
 * (features/dice-sets), which Theme > Dice offers; the Library lists them with folders and tags
 * kept under `dice:<id>`.
 */
import type { DiceSetFile } from '#lib/core/dice-sets/dice-set-file.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import { diceSets } from '#lib/features/dice-sets/dice-sets.svelte.ts';
import { diceKey, type LibraryItem } from './library-items.ts';

export interface DiceItem extends LibraryItem {
	kind: 'dice';
	/** One muted line under the name: its author. */
	sub: string;
}

const PREFIX = 'dice:';

/** Every dice set in this device's Library. */
export function diceItems(): DiceItem[] {
	return diceSets.list.map((set) => ({
		key: diceKey(set.id),
		kind: 'dice',
		name: set.name,
		haystack: foldForSearch([set.name, set.author ?? '', set.about ?? ''].join(' ')),
		sub: set.author ?? ''
	}));
}

/** The set behind a Library key, while it is still on this device. */
export function diceAt(key: string | undefined): DiceSetFile | undefined {
	return key?.startsWith(PREFIX) ? diceSets.get(key.slice(PREFIX.length)) : undefined;
}

/** The file Download saves: the set as Import takes it back. */
export const diceJson = (set: DiceSetFile): unknown => set;
