/**
 * A one night game's role drawn as a character, so it shows on the app's own token with its emoji
 * (the picture its file gives), its name and its ability line, all from
 * the game's file.
 */
import { teamTone } from '#lib/core/data/character-type.ts';
import type { Character } from '#lib/core/data/types.ts';
import type { NightParts } from '#lib/core/data/ruleset/read-night.ts';
import { roleOf, type NightRules } from '#lib/core/one-night/rules.ts';

export const roleName = (rules: NightRules, role: string): string => roleOf(rules, role).one;

export function roleCharacter(
	rules: Pick<NightParts, 'types' | 'alignments'>,
	role: string
): Character {
	const { id, one, alignment, ability, image } = roleOf(rules, role);
	return {
		id,
		name: one,
		// The app's token takes its colour from the type: red for the evil side, blue for the rest.
		type: teamTone(alignment, rules) === 'evil' ? 'demon' : 'townsfolk',
		// It is its game's own, never a custom character.
		game: 'one-night',
		// Its file's picture first; a role of someone's own with none shows the generic icon.
		...(image && { image }),
		ability,
		setup: false,
		reminders: [],
		remindersGlobal: [],
		special: []
	};
}
