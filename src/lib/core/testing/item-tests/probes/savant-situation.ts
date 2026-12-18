import { savantSituation } from '#lib/core/rules/savant/savant.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'savantSituation',
	about:
		'What the Savant at `seatId` may be told today: { mode, impaired?, falseSeat?, falseBy?, ... }.',
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return savantSituation(at.game, seatId as string, at.characters);
	}
};
