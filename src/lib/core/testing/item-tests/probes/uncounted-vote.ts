import { uncountedVote } from '#lib/core/rules/day/vote-weights.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'uncountedVote',
	about:
		"The character whose jinx lets `voter`'s player raise their hand though the vote may not count (the Organ Grinder's), or null.",
	game: true,
	args: { voter: { kind: 'character' } },
	run: (input, { voter }) => {
		const at = gameOf(input);
		return uncountedVote(at.game, voter as string, at.characters);
	}
};
