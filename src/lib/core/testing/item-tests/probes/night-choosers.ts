import { nightChoosers } from '#lib/core/rules/jinxes/jinx-choices.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightChoosers',
	about:
		'The characters on the board whose jinxes give them a night choice: { characterId, partners: [{ partner, choice }], who }.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return nightChoosers(at.game, at.characters);
	}
};
