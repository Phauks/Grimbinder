import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { ItemKind } from './library-items.ts';

/** The icon before a Library item, and a folder, in every list of them. */
export const KIND_ICONS: Record<ItemKind | 'folder', IconSlot> = {
	folder: 'folder',
	script: 'script',
	character: 'buildCharacter',
	collection: 'players',
	bundle: 'bundle',
	game: 'grimoire',
	mode: 'buildMode',
	rule: 'specialRule',
	art: 'appearance',
	achievements: 'achievement',
	laurel: 'laurel',
	motion: 'motion',
	'info-tokens': 'info',
	theme: 'appearance',
	clock: 'timer',
	table: 'deal',
	dice: 'roll',
	sound: 'sound',
	data: 'hide',
	background: 'boardSettings',
	connector: 'connector',
	converter: 'convert'
};
