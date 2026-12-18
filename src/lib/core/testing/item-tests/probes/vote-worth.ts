import { voteWorth } from '#lib/core/rules/day/vote-weights.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'voteWorth',
	about: 'How many votes a hand raised by `seat` counts as.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return voteWorth(at.game, seat as string, at.characters);
	}
};
