import { namedCharacterKill } from '#lib/core/rules/night/chosen-kills.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'namedCharacterKill',
	about:
		'Who may die when a kill names the character `named`: { storytellerChooses, seats }, the Storyteller choosing when it is not in play.',
	game: true,
	args: { named: { kind: 'character' } },
	run: (input, { named }) => {
		const at = gameOf(input);
		return namedCharacterKill(at.game, named as string, at.characters);
	}
};
