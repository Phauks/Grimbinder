/** How the File guide sorts the kinds, and one kind's parts. */
import type { SharedKind } from '#lib/core/modes/shared-kinds.ts';
import type { FileGuide, GuideObject } from '#lib/core/workshop/file-guide/index.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';

/** Where each kind is listed; a new kind fails the type check until it has a place. */
const GROUP_OF: Readonly<Record<SharedKind, 'play' | 'looks' | 'extras'>> = {
	game: 'play',
	'game-mode': 'play',
	'special-rule': 'play',
	script: 'play',
	character: 'play',
	collection: 'play',
	'art-pack': 'looks',
	background: 'looks',
	theme: 'looks',
	laurel: 'looks',
	'laurel-motion': 'looks',
	'nomination-clock': 'looks',
	'dice-set': 'looks',
	'sound-pack': 'looks',
	'info-tokens': 'extras',
	'data-pack': 'extras',
	achievements: 'extras',
	connector: 'extras',
	converter: 'extras',
	bundle: 'extras'
};

const kindsIn = (group: string) =>
	(Object.keys(GROUP_OF) as SharedKind[]).filter((kind) => GROUP_OF[kind] === group);

export const GUIDE_GROUPS: readonly { title: PlainMessageKey; kinds: readonly SharedKind[] }[] = [
	{ title: 'workshop.guide.play', kinds: kindsIn('play') },
	{ title: 'workshop.guide.looks', kinds: kindsIn('looks') },
	{ title: 'workshop.guide.extras', kinds: kindsIn('extras') }
];

export interface ObjectGroup {
	/** `''` for the file itself, else `setup.pool`. */
	path: string;
	objects: GuideObject[];
}

/** The part of the file a path is in: `setup.pool (script).extras` is in `setup.pool`. */
const PART = /^(?:rules \(\w+\)|[^.( ]+(?:\.[^.( ]+)?)/;

/** A guide's objects under one heading for each part of the file, in the guide's order. */
export function objectGroups(guide: FileGuide): ObjectGroup[] {
	const groups: ObjectGroup[] = [];
	for (const object of guide.objects) {
		const path = PART.exec(object.path)?.[0] ?? '';
		const group = groups.find((g) => g.path === path);
		if (group) group.objects.push(object);
		else groups.push({ path, objects: [object] });
	}
	return groups;
}

/** How many fields an object has, in all its shapes. */
export const fieldCount = (object: GuideObject): number =>
	object.fields.length + object.kinds.reduce((sum, kind) => sum + kind.fields.length, 0);
