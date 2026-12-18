import { demonInfo } from '#lib/core/rules/night/evil-info.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'demonInfo',
	about:
		'Who the Minion info and Demon info show as Minions and as the Demon beyond the true ones.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return demonInfo(at.game, at.characters);
	}
};
