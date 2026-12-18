import { swappableSeats } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'swappableSeats',
	about:
		"The seats `character`'s ability may swap characters between, given the `first` seat chosen when there is one.",
	game: true,
	args: { character: { kind: 'character' }, first: { kind: 'seat', optional: true } },
	run: (input, { character, first }) => {
		const at = gameOf(input);
		return swappableSeats(at.game, character as string, at.characters, first as string | undefined);
	}
};
