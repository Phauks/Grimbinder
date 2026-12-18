import { barredAbilities } from '#lib/core/rules/jinxes/jinxes.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'barredAbilities',
	about:
		"The abilities on the script a jinx bars `giver` from giving (the Boffin's Drunk), by character id.",
	game: false,
	args: { giver: { kind: 'character' } },
	run: (input, { giver }) => barredAbilities(giver as string, input.script, lookupOf(input))
};
