import { endCharacters } from '#lib/core/rules/game-end/end-reason.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'endCharacters',
	about: 'The characters on the script or in play that can end the game by their ability.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return endCharacters(at.game, at.characters);
	}
};
