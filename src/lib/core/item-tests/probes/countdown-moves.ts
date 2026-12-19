import { countdownMoves } from '#lib/core/rules/reminders/countdown.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'countdownMoves',
	about:
		"Tonight's step of `character`'s countdown reminders: { reminderId, seatId, to? }, each token swapped for `to` or taken off.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return countdownMoves(at.game, character as string, at.characters);
	}
};
