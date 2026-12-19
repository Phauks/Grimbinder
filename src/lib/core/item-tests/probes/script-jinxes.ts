import { scriptCharacterIds } from '#lib/core/model/characters.ts';
import { scriptJinxes } from '#lib/core/rules/jinxes/jinxes.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'scriptJinxes',
	about:
		"The jinxes between characters on the script, TPI's and the script's own: { characters, exclusive, source, ... }.",
	game: false,
	args: {},
	run: (input) =>
		scriptJinxes(
			input.data.jinxes,
			scriptCharacterIds(input.script),
			input.script.jinxes ?? [],
			lookupOf(input)
		)
};
