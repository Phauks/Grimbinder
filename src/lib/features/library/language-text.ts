/** What the Languages page calls the parts of an item and the texts in them. */
import type { ItemText } from '#lib/core/workshop/languages/item-texts.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** The parts with no name of their own in the file, by their place in it. */
const PARTS = {
	_meta: 'script',
	'game.terms': 'terms',
	'game.types': 'types',
	'game.alignments': 'teams',
	'game.rounds.phases': 'rounds',
	'game.rounds.nightOrder': 'nightOrder',
	'game.election.words': 'vote',
	'game.places': 'places',
	'game.rulebook': 'rulebook',
	scripts: 'scripts',
	infoTokens: 'infoTokens',
	modesAndRules: 'modesAndRules',
	sounds: 'sounds',
	achievements: 'achievements',
	cards: 'cards'
} as const;

const FIELDS = [
	'name',
	'about',
	'description',
	'ability',
	'firstNightReminder',
	'otherNightReminder',
	'reminders',
	'remindersGlobal',
	'flavor',
	'bootlegger',
	'one',
	'many',
	'term',
	'text',
	'options',
	'roles'
] as const;

const isPart = (part: string): part is keyof typeof PARTS => Object.hasOwn(PARTS, part);

/** A part's heading: its own name (Empath), else what it holds. */
export function partTitle({ part, partName }: ItemText): string {
	if (partName) return partName;
	if (!part) return t('languages.item');
	return isPart(part) ? t(`languages.part.${PARTS[part]}`) : t('languages.part.other');
}

/** A text's label. A game's own word is named by its key, in words: `failTrack` is Fail track. */
export function fieldLabel({ field, number }: ItemText): string {
	const known = FIELDS.find((name) => name === field);
	const words = field.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);
	const label = known
		? t(`languages.field.${known}`)
		: words.charAt(0).toUpperCase() + words.slice(1);
	return number === undefined ? label : t('languages.fieldNumber', { field: label, number });
}
