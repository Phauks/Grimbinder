import { ownJinxRules } from '#lib/core/rules/jinxes/jinxes.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'ownJinxRules',
	about:
		"The jinx rules in `owner`'s rules block for its jinx with `partner`, when both are on the script; null otherwise.",
	game: false,
	args: { owner: { kind: 'character' }, partner: { kind: 'character' } },
	run: (input, { owner, partner }) =>
		ownJinxRules({ script: input.script }, owner as string, partner as string, lookupOf(input))
};
