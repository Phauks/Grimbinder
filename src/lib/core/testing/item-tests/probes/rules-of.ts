import { rulesOf } from '#lib/core/data/rules/index.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'rulesOf',
	about: "`character`'s rules block, as its rules file or script entry writes it, or null.",
	game: false,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => rulesOf(character as string, lookupOf(input))
};
