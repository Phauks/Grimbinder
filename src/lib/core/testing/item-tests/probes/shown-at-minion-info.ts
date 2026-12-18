import { shownAtMinionInfo } from '#lib/core/rules/night/shown-to.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'shownAtMinionInfo',
	about: 'The characters in play the Minions are shown at Minion info (the Damsel).',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return shownAtMinionInfo(at.game, at.characters);
	}
};
