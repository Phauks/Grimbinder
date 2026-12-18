/**
 * Every probe a test may use (`format.ts`), by the id a tests file names it with. A new
 * question for tests is a new file in this folder and a line here, with its own tests in
 * `probes.test.ts`.
 */
import { deadVotes } from './dead-votes.ts';
import { gameEndsProbe } from './game-ends.ts';
import { killMax } from './kill-max.ts';
import { linkedDeathsProbe } from './linked-deaths.ts';
import { nightSteps } from './night-steps.ts';
import type { Probe } from './probe.ts';
import { scriptCustom } from './script-custom.ts';
import { scriptGame } from './script-game.ts';
import { scriptProblems } from './script-problems.ts';
import { setupCheck } from './setup-check.ts';
import { setupCountsProbe } from './setup-counts.ts';
import { votesNeeded } from './votes-needed.ts';
import { voteWorthProbe } from './vote-worth.ts';

export const PROBES = {
	'script.game': scriptGame,
	'script.problems': scriptProblems,
	'script.custom': scriptCustom,
	'setup.counts': setupCountsProbe,
	'setup.check': setupCheck,
	'night.steps': nightSteps,
	'night.killMax': killMax,
	'day.votesNeeded': votesNeeded,
	'day.deadVotes': deadVotes,
	'day.voteWorth': voteWorthProbe,
	'death.linked': linkedDeathsProbe,
	'game.ends': gameEndsProbe
} satisfies Record<string, Probe>;

export type ProbeId = keyof typeof PROBES;
