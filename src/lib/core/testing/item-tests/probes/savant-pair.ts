import { savantPair, savantStatements, type SavantMode } from '#lib/core/rules/savant/savant.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'savantPair',
	about:
		'The pair of statements the app suggests for `seatId` in `mode`, picked from `savantStatements` with a `random` that always returns this number (0 to 1).',
	game: true,
	args: {
		seatId: { kind: 'seat' },
		mode: { kind: 'choice', of: ['one-each', 'both-true', 'both-false'] },
		random: { kind: 'number' }
	},
	run: (input, { seatId, mode, random }) => {
		const at = gameOf(input);
		const pool = savantStatements(at.game, seatId as string, at.characters);
		return savantPair(pool, mode as SavantMode, () => random as number);
	}
};
