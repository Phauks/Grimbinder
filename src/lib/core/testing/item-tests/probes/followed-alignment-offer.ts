import { followedAlignmentOffer } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'followedAlignmentOffer',
	about:
		"The alignment change a reminder on `seat` offers its owner now that `seat`'s alignment changed (the Ogre's optional rule): { into, seatId, characterId, alignment }; null for none.",
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return followedAlignmentOffer(at.game, seat as string, at.characters);
	}
};
