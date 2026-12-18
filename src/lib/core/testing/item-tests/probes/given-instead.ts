import { scriptCharacterIds } from '#lib/core/model/characters.ts';
import { givenInstead } from '#lib/core/rules/jinxes/jinxes.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'givenInstead',
	about:
		'Who gets `ability` instead when `giver` would give it, by a jinx between them on the script; null when no jinx changes it.',
	game: false,
	args: { giver: { kind: 'character' }, ability: { kind: 'character' } },
	run: (input, { giver, ability }) =>
		givenInstead(
			giver as string,
			ability as string,
			scriptCharacterIds(input.script),
			lookupOf(input)
		)
};
