import { nominatorsAfterExecution } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nominatorsAfterExecution',
	about:
		'Who may still nominate once `executed` ({ seatId, dies }) is executed today; without it, by the day as it stands.',
	game: true,
	args: { executed: { kind: 'any', optional: true } },
	run: (input, { executed }) => {
		const at = gameOf(input);
		return nominatorsAfterExecution(
			at.game,
			executed as Parameters<typeof nominatorsAfterExecution>[1],
			at.characters
		);
	}
};
