import { madnessOffer } from '#lib/core/rules/day/madness.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'madnessOffer',
	about:
		"What breaking `characterId`'s madness lets the Storyteller do to `seatId` now (the Mutant's execution), or null.",
	game: true,
	args: { characterId: { kind: 'character' }, seatId: { kind: 'seat' } },
	run: (input, { characterId, seatId }) => {
		const at = gameOf(input);
		return madnessOffer(at.game, characterId as string, seatId as string, at.characters);
	}
};
