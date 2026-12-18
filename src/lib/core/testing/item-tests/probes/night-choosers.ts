import { nightChoosers } from '#lib/core/rules/jinxes/jinx-choices.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightChoosers',
	about:
		'The characters in play that choose a player each night by a jinx (`nightChoice`): { characterId, partners, who }.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return nightChoosers(at.game, at.characters);
	}
};
