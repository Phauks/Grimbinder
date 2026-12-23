/**
 * A one night game's role drawn as a character, so it shows on the app's own token with its emoji
 * (`static/data/icons/<game>/<role>.svg`, or the picture its file gives), its name and its ability line, all from the game's
 * file.
 */
import { teamTone } from '#lib/core/data/character-type.ts';
import type { Character } from '#lib/core/data/types.ts';
import type { NightParts } from '#lib/core/data/ruleset/read-night.ts';
import { NIGHT_GAMES, roleOf, type NightRules } from '#lib/core/one-night/rules.ts';

export const roleName = (rules: NightRules, role: string): string => roleOf(rules, role).one;

/** The game whose icon a role has: the app's own one, for a game made from it too. */
const iconGame = ({ id, one }: { id: string; one: string }): string | undefined =>
	NIGHT_GAMES.find((game) => game.types.some((type) => type.id === id && type.one === one))?.id;

/** The game of a role in a file still being made, which may have no id yet. */
const OWN = 'own';

export function roleCharacter(
	rules: Pick<NightParts, 'types' | 'alignments'> & { id?: string },
	role: string
): Character {
	const { id, one, alignment, ability, image } = roleOf(rules, role);
	const game = iconGame({ id, one });
	return {
		id,
		name: one,
		// The app's token takes its colour from the type: red for the evil side, blue for the rest.
		type: teamTone(alignment, rules) === 'evil' ? 'demon' : 'townsfolk',
		// Its file's picture first; a role of someone's own with none shows the generic icon.
		// It is its game's own either way, never a custom character.
		...(image && { image }),
		game: (image ? undefined : game) ?? rules.id ?? OWN,
		ability,
		setup: false,
		reminders: [],
		remindersGlobal: [],
		special: []
	};
}
