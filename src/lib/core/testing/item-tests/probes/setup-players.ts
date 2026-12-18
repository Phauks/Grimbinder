import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { travellerRange } from '#lib/core/rules/setup/bag-plan.ts';
import type { Probe } from './probe.ts';

/**
 * How many of `players` join as Travellers, beyond the game's table (Blood on the Clocktower's
 * past 15). A game with no Travellers has none.
 */
export const probe: Probe = {
	id: 'setup.travellers',
	about: 'How many of `players` players must join as Travellers, beyond the game’s table.',
	game: false,
	args: { players: { kind: 'players' } },
	run: ({ script }, { players }) => travellerRange(players as number, 0, rulesetOf(script)).min
};
