import { picksCharacterOnlyBy } from '#lib/core/rules/jinxes/holder-jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'picksCharacterOnlyBy',
	about:
		"Who chooses only the character, not the player, when `character`'s ability changes a player (by a jinx on its holder), or null.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return picksCharacterOnlyBy(at.game, character as string, at.characters);
	}
};
