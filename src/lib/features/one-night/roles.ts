/**
 * A one night game's role drawn as a character, so it shows on the app's own token with its emoji
 * (`static/data/icons/<game>/<role>.svg`), its name and its ability line, all from the game's
 * file.
 */
import { teamTone } from '#lib/core/data/character-type.ts';
import type { Character } from '#lib/core/data/types.ts';
import { roleOf, type NightRules } from '#lib/core/one-night/rules.ts';

/** The one night games the app brings, by their id in New game's Game drop-down. */
export type OneNightTitle = 'one-night' | 'cheese-thief';

export const roleName = (rules: NightRules, role: string): string => roleOf(rules, role).one;

export function roleCharacter(rules: NightRules, role: string): Character {
	const { id, one, alignment, ability } = roleOf(rules, role);
	return {
		id,
		name: one,
		// The app's token takes its colour from the type: red for the evil side, blue for the rest.
		type: teamTone(alignment, rules) === 'evil' ? 'demon' : 'townsfolk',
		game: rules.id,
		ability,
		setup: false,
		reminders: [],
		remindersGlobal: [],
		special: []
	};
}
