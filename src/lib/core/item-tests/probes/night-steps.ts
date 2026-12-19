import { boardNightSteps } from '#lib/core/rules/night/board-steps.ts';
import { gameOf, type Probe } from './probe.ts';

/** The night's steps in order, by id: a character's id, or dusk, dawn and the info steps. */
export const probe: Probe = {
	id: 'night.steps',
	about: "The night's steps in order, by id, on the `first` or `other` nights.",
	game: true,
	args: { night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { night }) => {
		const at = gameOf(input);
		return boardNightSteps(at.game, at.characters, night as 'first' | 'other', input.data).map(
			(step) => step.id
		);
	}
};
