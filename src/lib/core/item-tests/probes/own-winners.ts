import { ownWinners } from '#lib/core/rules/game-end/end-reason.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'ownWinners',
	about: 'The players who win on their own as the game stands, whichever team won.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return ownWinners(at.game, at.characters);
	}
};
