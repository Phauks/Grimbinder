import { madAsOf } from '#lib/core/rules/abilities/mad-as.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'madAsOf',
	about: 'Whom `seat` is mad as, by each reminder on them: { characterId, by, reminderId }.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return madAsOf(at.game, seat as string, at.characters);
	}
};
