import { ownWinners } from '#lib/core/rules/game-end/end-reason.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'ownWinners',
	about:
		'The players who win on their own as the game stands, whichever team won (`winner`, for a player who predicted it).',
	game: true,
	args: { winner: { kind: 'text', optional: true } },
	run: (input, { winner }) => {
		const at = gameOf(input);
		return ownWinners(at.game, at.characters, winner as string | undefined);
	}
};
