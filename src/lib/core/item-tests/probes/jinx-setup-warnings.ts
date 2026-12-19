import { scriptCharacterIds } from '#lib/core/model/characters.ts';
import { jinxSetupWarnings, scriptJinxes } from '#lib/core/rules/jinxes/jinxes.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'jinxSetupWarnings',
	about:
		"The setup warnings for jinxed characters chosen together, from the script's jinxes, when `inPlay` are chosen: { characters, jinx, message }; [] when none.",
	game: false,
	args: { inPlay: { kind: 'characters' } },
	run: (input, { inPlay }) => {
		const jinxes = scriptJinxes(
			input.data.jinxes,
			scriptCharacterIds(input.script),
			input.script.jinxes ?? [],
			lookupOf(input)
		);
		return jinxSetupWarnings(jinxes, inPlay as string[]);
	}
};
