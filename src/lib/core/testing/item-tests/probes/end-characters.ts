import { endCharacters } from '#lib/core/rules/game-end/end-reason.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'endCharacters',
	about:
		'The characters the End game dialog offers to end the game by now (in play, on the script or as rule characters).',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return endCharacters(at.game, at.characters);
	}
};
