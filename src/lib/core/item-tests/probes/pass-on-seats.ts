import { passOnSeats } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'passOnSeats',
	about: "The seats `character`'s ability may pass on to now (its `passesOn`), in seating order.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return passOnSeats(at.game, character as string, at.characters);
	}
};
