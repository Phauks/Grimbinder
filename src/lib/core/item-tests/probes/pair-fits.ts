import { pairFits, type SavantMode, type SavantStatement } from '#lib/core/rules/savant/savant.ts';
import type { Probe } from './probe.ts';

export const probe: Probe = {
	id: 'pairFits',
	about:
		'Whether statements `a` and `b` (each as much of a statement as it reads, such as { "truth": "true" }) make a pair `mode` allows; null while one is unmarked.',
	game: false,
	args: {
		a: { kind: 'any' },
		b: { kind: 'any' },
		mode: { kind: 'choice', of: ['one-each', 'both-true', 'both-false'] }
	},
	run: (_input, { a, b, mode }) =>
		pairFits(a as SavantStatement, b as SavantStatement, mode as SavantMode)
};
