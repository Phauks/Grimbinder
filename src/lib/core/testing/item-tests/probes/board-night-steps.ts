import type { Night } from '#lib/core/model/overrides.ts';
import { boardNightSteps } from '#lib/core/rules/night/board-steps.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'boardNightSteps',
	about:
		"The night's steps on the board in full, on the `first` or `other` nights: { id, kind, gained?, impaired?, notes, ... }.",
	game: true,
	args: { night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { night }) => {
		const at = gameOf(input);
		return boardNightSteps(at.game, at.characters, night as Night, input.data);
	}
};
