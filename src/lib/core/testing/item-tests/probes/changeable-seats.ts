import { changeableSeats } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'changeableSeats',
	about: "The seats `character`'s ability may change the character of now, in seating order.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return changeableSeats(at.game, character as string, at.characters);
	}
};
