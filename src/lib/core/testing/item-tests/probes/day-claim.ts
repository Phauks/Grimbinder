import { dayClaim } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayClaim',
	about: 'What the day log keeps for `character`\'s public claim ("guesses", ...), or null.',
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return dayClaim(at.game, character as string, at.characters);
	}
};
