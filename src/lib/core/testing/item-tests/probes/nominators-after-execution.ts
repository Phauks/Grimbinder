import { nominatorsAfterExecution } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nominatorsAfterExecution',
	about:
		'The seats the Storyteller prompts to nominate again after an execution (the Butcher); `executed` ({ seatId, dies }) for one not yet logged, else the day as logged.',
	game: true,
	args: { executed: { kind: 'any', optional: true } },
	run: (input, { executed }) => {
		const at = gameOf(input);
		return nominatorsAfterExecution(
			at.game,
			executed as { seatId: string; dies: boolean } | undefined,
			at.characters
		);
	}
};
