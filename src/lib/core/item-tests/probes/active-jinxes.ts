import { scriptCharacterIds } from '#lib/core/model/characters.ts';
import { activeJinxes, scriptJinxes } from '#lib/core/rules/jinxes/jinxes.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'activeJinxes',
	about: "The script's jinxes that apply with `inPlay` in play: both of their characters are.",
	game: false,
	args: { inPlay: { kind: 'characters' } },
	run: (input, { inPlay }) => {
		const jinxes = scriptJinxes(
			input.data.jinxes,
			scriptCharacterIds(input.script),
			input.script.jinxes ?? [],
			lookupOf(input)
		);
		return activeJinxes(jinxes, inPlay as string[]);
	}
};
