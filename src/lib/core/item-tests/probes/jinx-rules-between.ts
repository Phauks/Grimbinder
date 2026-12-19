import { jinxRulesBetween } from '#lib/core/rules/jinxes/jinx-pairs.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'jinxRulesBetween',
	about: 'The jinx rules between characters `a` and `b`, from both rules blocks; null when none.',
	game: false,
	args: { a: { kind: 'character' }, b: { kind: 'character' } },
	run: (input, { a, b }) => jinxRulesBetween(a as string, b as string, lookupOf(input))
};
