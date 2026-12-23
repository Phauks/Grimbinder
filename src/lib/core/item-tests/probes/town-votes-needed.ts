import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { townCounts } from '#lib/core/rules/day/voting.ts';
import { townVoting } from '#lib/core/rules/day/voting-table.ts';
import { publicProjection } from '#lib/core/sync/public-projection.ts';
import { gameOf, type Probe } from './probe.ts';

/**
 * How many votes the day's elimination needs as players' phones count it: from the seats the
 * room sends them, by the game's own day vote. It should match `day.votesNeeded`.
 */
export const probe: Probe = {
	id: 'day.townVotesNeeded',
	about: "How many votes the day's elimination needs, as players' devices count it.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		const seats = publicProjection(at.game, undefined, undefined, undefined, at.characters).seats;
		return (
			townCounts(seats, townVoting(seats, at.characters), rulesetOf(at.game.script)).needed ?? null
		);
	}
};
