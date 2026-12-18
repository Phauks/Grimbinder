import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { gameOf, type Probe } from './probe.ts';

/** Each way the game has ended now: who wins and by which rule; [] while it goes on. */
export const probe: Probe = {
	id: 'game.ends',
	about: 'Each way the game has ended now, as { winner, rule }; [] while it goes on.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return gameEnds(at.game, at.characters).map(({ winner, rule }) => ({ winner, rule }));
	}
};
