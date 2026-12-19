import { exileSavers } from '#lib/core/rules/abilities/protection.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'exileSavers',
	about:
		'What may keep `seat` alive when exiled, for the Storyteller to pick: { source, problem? }, `problem` when it may not apply.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return exileSavers(at.game, seat as string, at.characters);
	}
};
