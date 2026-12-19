import { arbitraryDeathPartners } from '#lib/core/rules/jinxes/jinxes.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'arbitraryDeathPartners',
	about:
		'The characters whose jinx with `changer` makes deaths arbitrary when it creates a second living Demon, on the script.',
	game: false,
	args: { changer: { kind: 'character' } },
	run: (input, { changer }) =>
		arbitraryDeathPartners(
			input.at?.game ?? { script: input.script },
			changer as string,
			lookupOf(input)
		)
};
