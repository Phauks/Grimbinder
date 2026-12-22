import { ownWinners, playerWon } from '#lib/core/rules/game-end/end-reason.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'playersWhoWon',
	about: 'The players who won a game that team `winner` won, with those who win on their own.',
	game: true,
	args: { winner: { kind: 'text' } },
	run: (input, { winner }) => {
		const { game, characters } = gameOf(input);
		const own = ownWinners(game, characters, String(winner));
		return game.seating.filter((id) => playerWon(game, characters, id, String(winner), own));
	}
};
