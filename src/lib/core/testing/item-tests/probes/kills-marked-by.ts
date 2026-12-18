import { killsMarkedBy } from '#lib/core/rules/jinxes/jinx-effects.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'killsMarkedBy',
	about:
		"The jinx partner whose token on `seatId` lets `killer`'s kill work on them (the Lleech's host), or null.",
	game: true,
	args: { killer: { kind: 'character' }, seatId: { kind: 'seat' } },
	run: (input, { killer, seatId }) => {
		const at = gameOf(input);
		return killsMarkedBy(at.game, killer as string, seatId as string, at.characters);
	}
};
