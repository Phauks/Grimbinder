import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { gameOf, type Probe } from './probe.ts';

/** `gameEnds` with today over (`dayEnded`), for the rules checked at dusk. */
export const probe: Probe = {
	id: 'gameEndsAtDusk',
	about:
		'Each way the game has ended once today is over (its dusk rules checked too), in full; [] while it goes on.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return gameEnds(at.game, at.characters, { dayEnded: true });
	}
};
