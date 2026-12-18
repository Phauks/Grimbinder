import { withNightInfo } from '#lib/core/rules/night/info/steps.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'withNightInfo',
	about:
		"The steps the night adds beyond the characters' own on the `first` or `other` nights (gained abilities, the Storyteller's, jinx choices), each with what it works out: { id, gained?, info?, ... }.",
	game: true,
	args: { night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { night }) => {
		const at = gameOf(input);
		return withNightInfo([], at.game, at.characters, night as 'first' | 'other');
	}
};
