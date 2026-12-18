import { nominatorsAfterExecution } from '#lib/core/rules/day/nominations.ts';
import type { SeatId } from '#lib/core/model/types.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nominatorsAfterExecution',
	about:
		'The seats that may nominate again once `executed` ({ "seatId": "@2", "dies": true }) is executed today.',
	game: true,
	args: { executed: { kind: 'any' } },
	run: (input, { executed }) => {
		const at = gameOf(input);
		return nominatorsAfterExecution(
			at.game,
			executed as { seatId: SeatId; dies: boolean },
			at.characters
		);
	}
};
