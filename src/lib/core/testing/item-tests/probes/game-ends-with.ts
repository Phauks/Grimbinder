import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'gameEndsWith',
	about:
		'Each way the game has ended now, in full, as `gameEnds` with its options: `dayEnded` once Dusk is ticked, `demonExecutedBy` a special rule; [] while it goes on.',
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
