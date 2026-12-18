import type { Nomination } from '#lib/core/testing/votes.ts';
import { tallyOf } from '#lib/core/testing/votes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'tallyOf',
	about:
		'The tally of `nomination`\'s votes as each counts now, such as { "votes": { "voters": ["@2", "@imp"] } }: { total, votes: [{ seatId, worth }] }, or null with no votes.',
	game: true,
	args: { nomination: { kind: 'any' } },
	run: (input, { nomination }) => {
		const at = gameOf(input);
		return tallyOf(at.game, nomination as Nomination, at.characters);
	}
};
