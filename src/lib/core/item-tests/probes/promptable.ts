import { gameEnds, promptable } from '#lib/core/rules/game-end/game-end.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'promptable',
	about:
		'The ways the game has ended now that the app offers to end it by: those nothing holds back, in full.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return promptable(gameEnds(at.game, at.characters));
	}
};
