import { cantTurnGood } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'cantTurnGood',
	about:
		"Why evil `seat` can't turn good by their own ability (a jinx on the character the Pit-Hag made them): { characterId, via }, or null.",
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return cantTurnGood(at.game, seat as string, at.characters);
	}
};
