import { withStorytellerSteps } from '#lib/core/rules/abilities/gained-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'withStorytellerSteps',
	about:
		"The night steps added on the `night` for the abilities the Storyteller holds (the Summoner's, by a jinx): { id, ... }.",
	game: true,
	args: { night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { night }) => {
		const at = gameOf(input);
		return withStorytellerSteps([], at.game, at.characters, night as 'first' | 'other');
	}
};
