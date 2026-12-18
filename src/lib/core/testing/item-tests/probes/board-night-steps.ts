import { boardNightSteps } from '#lib/core/rules/night/board-steps.ts';
import { gameOf, type Probe } from './probe.ts';

/** `night.steps` answers with step ids; this one keeps each step whole. */
export const probe: Probe = {
	id: 'boardNightSteps',
	about:
		"The board's night steps in order on the `first` or `other` nights, each in full: { id, kind, reminder, notes, ... }.",
	game: true,
	args: { night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { night }) => {
		const at = gameOf(input);
		return boardNightSteps(at.game, at.characters, night as 'first' | 'other', input.data);
	}
};
