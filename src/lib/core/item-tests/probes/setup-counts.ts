import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { setupCounts } from '#lib/core/data/ruleset/ports.ts';
import type { Probe } from './probe.ts';

/** How many of each character type the game deals to a number of players. */
export const probe: Probe = {
	id: 'setup.counts',
	about: 'How many of each character type the game deals to `players` players, by type id.',
	game: false,
	args: { players: { kind: 'players' } },
	run: ({ script }, { players }) => setupCounts(rulesetOf(script), players as number) ?? null
};
