import { changeableSeats } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'changeableSeats',
	about: "The seats `characterId`'s ability may change the character of now.",
	game: true,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => {
		const at = gameOf(input);
		return changeableSeats(at.game, characterId as string, at.characters);
	}
};
