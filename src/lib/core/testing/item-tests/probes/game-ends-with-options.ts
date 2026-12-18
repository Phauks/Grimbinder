import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { gameOf, type Probe } from './probe.ts';

/** `gameEnds` with its options, which the `gameEnds` probe leaves out. */
export const probe: Probe = {
	id: 'gameEndsWithOptions',
	about:
		'Each way the game has ended now, in full, as `gameEnds` with its options: `dayEnded` (Dusk has been ticked), `demonExecutedBy`.',
	game: true,
	args: {
		dayEnded: { kind: 'boolean', optional: true },
		demonExecutedBy: { kind: 'text', optional: true }
	},
	run: (input, { dayEnded, demonExecutedBy }) => {
		const at = gameOf(input);
		return gameEnds(at.game, at.characters, {
			...(dayEnded === undefined ? {} : { dayEnded: dayEnded as boolean }),
			...(demonExecutedBy === undefined ? {} : { demonExecutedBy: demonExecutedBy as string })
		});
	}
};
