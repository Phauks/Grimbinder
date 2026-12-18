import { voteHints } from '#lib/core/rules/day/vote-weights.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'voteHints',
	about:
		'What the vote panel shows for each seat in play, in seat order: { seatId, worth, needsToken?, ghostVote?, ... }.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return voteHints(at.game, at.characters);
	}
};
