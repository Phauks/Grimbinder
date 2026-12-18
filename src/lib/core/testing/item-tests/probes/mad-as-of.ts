import { madAsOf } from '#lib/core/rules/abilities/mad-as.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'madAsOf',
	about: 'The characters `seatId` must be mad as: { characterId, by, reminderId }.',
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return madAsOf(at.game, seatId as string, at.characters);
	}
};
