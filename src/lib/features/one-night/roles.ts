/**
 * A One Night or Cheese Thief role drawn as a character, so it shows on the app's own token
 * with its emoji (`static/data/icons/<game>/<role>.svg`) and the game's role name. The ability
 * line is ours, never the rulebook's.
 */
import type { Character, CharacterType } from '#lib/core/data/types.ts';
import type { CheeseRole } from '#lib/core/one-night/cheese-thief.ts';
import type { OneNightRole } from '#lib/core/one-night/one-night.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** The two One Night games, by their id in New game's Game drop-down. */
export type OneNightTitle = 'one-night' | 'cheese-thief';

const TYPES: Partial<Record<OneNightRole | CheeseRole, CharacterType>> = {
	werewolf: 'demon',
	thief: 'demon',
	minion: 'minion',
	tanner: 'outsider',
	fallmouse: 'outsider'
};

/** The role's name, in the game's own words. */
export const roleName = (role: OneNightRole | CheeseRole): string => t(`one-night.role.${role}`);

export function roleCharacter(game: OneNightTitle, role: OneNightRole | CheeseRole): Character {
	return {
		id: role,
		name: roleName(role),
		type: TYPES[role] ?? 'townsfolk',
		game,
		ability: t(`one-night.ability.${role}`),
		setup: false,
		reminders: [],
		remindersGlobal: [],
		special: []
	};
}
