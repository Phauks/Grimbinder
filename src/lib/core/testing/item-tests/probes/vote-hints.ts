import { voteHints } from '#lib/core/rules/day/vote-weights.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'voteHints',
	about:
		"Every seat in play's voting facts, in seat order: { seatId, worth, worthFrom, ghostVote?, mayNotVote?, onlyWith?, mustVote?, needsToken? }.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return voteHints(at.game, at.characters);
	}
};
