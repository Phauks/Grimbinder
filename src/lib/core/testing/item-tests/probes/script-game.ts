import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { Probe } from './probe.ts';

/** The id of the game the script plays. */
export const probe: Probe = {
	id: 'script.game',
	about: 'The id of the game the script plays, such as "werewolf".',
	game: false,
	args: {},
	run: ({ script }) => rulesetOf(script).id
};
