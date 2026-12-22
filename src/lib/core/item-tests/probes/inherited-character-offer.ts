import { inheritedCharacterOffer } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'inheritedCharacterOffer',
	about:
		"The change offered once `seat` has died: the player who takes over their character ({ into: 'character', seatId, characterId, alignment }), such as the Doppelganger; null when none.",
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return inheritedCharacterOffer(at.game, seat as string, at.characters);
	}
};
