import { ownJinxRules } from '#lib/core/rules/jinxes/jinxes.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'ownJinxRules',
	about:
		"`owner`'s jinx rules for `partner` while the script (the game's, when there is one) holds both; null when none.",
	game: false,
	args: { owner: { kind: 'character' }, partner: { kind: 'character' } },
	run: (input, { owner, partner }) =>
		ownJinxRules(
			input.at?.game ?? { script: input.script },
			owner as string,
			partner as string,
			lookupOf(input)
		)
};
