import { boardNightSteps } from '#lib/core/rules/night/board-steps.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'boardNightSteps',
	about:
		"The night's steps in order on the `first` or `other` nights, in full: { id, character, reminder, afterDawn?, gained?, ... }; `night.steps` gives their ids.",
	game: true,
	args: { night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { night }) => {
		const at = gameOf(input);
		return boardNightSteps(at.game, at.characters, night as 'first' | 'other', input.data);
	}
};
