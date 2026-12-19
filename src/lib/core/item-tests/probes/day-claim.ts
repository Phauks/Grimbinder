import { dayClaim } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayClaim',
	about: 'The kind of day claim the ability of `character` makes ("guesses", ...), or null.',
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return dayClaim(at.game, character as string, at.characters);
	}
};
