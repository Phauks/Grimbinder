import { gameEnds, suggestedWinner } from '#lib/core/rules/game-end/game-end.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'suggestedWinner',
	about: 'The team the app suggests has won now ("good" or "evil"), or null.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return suggestedWinner(gameEnds(at.game, at.characters));
	}
};
