import { endCharacters } from '#lib/core/rules/game-end/end-reason.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'endCharacters',
	about: 'The characters in play whose ability may end the game now.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return endCharacters(at.game, at.characters);
	}
};
