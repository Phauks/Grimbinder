import { borrowedCopyHolder } from '#lib/core/rules/abilities/borrowed-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'borrowedCopyHolder',
	about:
		"The character holding the ability whose own copy `reminder` ({ characterId, ownerSeatId }) is, or null when it is the character's own reminder.",
	game: true,
	args: { reminder: { kind: 'any' } },
	run: (input, { reminder }) => {
		const at = gameOf(input);
		return borrowedCopyHolder(
			at.game,
			reminder as Parameters<typeof borrowedCopyHolder>[1],
			at.characters
		);
	}
};
