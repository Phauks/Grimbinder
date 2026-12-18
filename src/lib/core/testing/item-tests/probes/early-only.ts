import { earlyOnly } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'earlyOnly',
	about:
		'The only characters `characterId` may create on its early night, by a jinx (the Pukka); null when it is not early.',
	game: true,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => {
		const at = gameOf(input);
		return earlyOnly(at.game, characterId as string, at.characters);
	}
};
