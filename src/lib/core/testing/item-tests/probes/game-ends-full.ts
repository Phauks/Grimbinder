import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'gameEnds',
	about:
		'Each way the game has ended now, in full (winner, rule, what holds it); [] while it goes on.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return gameEnds(at.game, at.characters);
	}
};
