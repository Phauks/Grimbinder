import { shownToSeats } from '#lib/core/rules/night/shown-to.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'shownToSeats',
	about:
		"The seats `character`'s player is shown to at night (its `shownTo`), in seating order; null when it has no such rule.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return shownToSeats(at.game, character as string, at.characters);
	}
};
