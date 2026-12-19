import { guessLimit } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'guessLimit',
	about: 'How many guesses the day claim of `character` allows, or null.',
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return guessLimit(at.game, character as string, at.characters);
	}
};
