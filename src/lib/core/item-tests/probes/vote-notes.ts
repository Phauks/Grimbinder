import { voteNotes } from '#lib/core/rules/day/vote-weights.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'voteNotes',
	about:
		'The seats whose vote is unusual today, as `voteHints` gives them: { seatId, worth, mustVote?, mayNotVote?, ... }.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return voteNotes(at.game, at.characters);
	}
};
