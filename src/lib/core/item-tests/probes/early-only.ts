import { earlyOnly } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'earlyOnly',
	about:
		'The only characters `character` may create on its early night, by a jinx (the Pukka); null when it is not early.',
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return earlyOnly(at.game, character as string, at.characters);
	}
};
