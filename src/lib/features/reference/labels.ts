import { CHARACTER_TYPES, type CharacterType } from '#lib/core/data/types.ts';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { typeWord } from '#lib/core/data/ruleset/ports.ts';

const word = (type: CharacterType) => typeWord(BOTC, type);

/** Group headings, in the ruleset's words (`data/ruleset/botc.json` terms). */
export const TYPE_PLURALS: Record<CharacterType, string> = Object.fromEntries(
	CHARACTER_TYPES.map((type) => [type, word(type).many])
) as Record<CharacterType, string>;

/** One character type's name, in the ruleset's words. */
export const TYPE_LABELS: Record<CharacterType, string> = Object.fromEntries(
	CHARACTER_TYPES.map((type) => [type, word(type).one])
) as Record<CharacterType, string>;

/** TPI's edition ids as shown to people; unknown ids are shown as they are. */
export const EDITION_LABELS: Record<string, string> = {
	tb: 'Trouble Brewing',
	bmr: 'Bad Moon Rising',
	snv: 'Sects & Violets',
	carousel: 'Carousel',
	fabled: 'Fabled',
	loric: 'Loric'
};
