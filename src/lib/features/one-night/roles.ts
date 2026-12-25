/**
 * A one night game's role drawn as a character, so it shows on the app's own token with its emoji
 * (`static/data/icons/<game>/<role>.svg`, or the picture its file gives), its name and its ability line, all from the game's
 * file.
 */
import { teamTone } from '#lib/core/data/character-type.ts';
import { imageColourFor } from '#lib/core/data/image-colour.ts';
import type { Character } from '#lib/core/data/types.ts';
import type { NightParts } from '#lib/core/data/ruleset/read-night.ts';
import { NIGHT_GAMES, roleOf, type NightRules } from '#lib/core/one-night/rules.ts';

export const roleName = (rules: NightRules, role: string): string => roleOf(rules, role).one;

/** The game whose icon a role has: the app's own one, for a game made from it too. */
const iconGame = ({ id, one }: { id: string; one: string }): string | undefined =>
	NIGHT_GAMES.find((game) => game.types.some((type) => type.id === id && type.one === one))?.id;

export function roleCharacter(
	rules: Pick<NightParts, 'types' | 'alignments'>,
	role: string
): Character {
	const { id, one, alignment, ability, image, imageColour } = roleOf(rules, role);
	const game = iconGame({ id, one });
	const tone = teamTone(alignment, rules);
	// Its side's colour is found here, as the token only knows the type below.
	const colour = image && imageColour && imageColourFor(imageColour, alignment, tone);
	return {
		id,
		name: one,
		// The app's token takes its colour from the type: red for the evil side, blue for the rest.
		type: tone === 'evil' ? 'demon' : 'townsfolk',
		// Its file's picture first; a role of someone's own with none shows the generic icon.
		...(image ? { image } : game ? { game } : {}),
		...(colour ? { imageColour: { colour, strength: imageColour?.strength } } : {}),
		ability,
		setup: false,
		reminders: [],
		remindersGlobal: [],
		special: []
	};
}
