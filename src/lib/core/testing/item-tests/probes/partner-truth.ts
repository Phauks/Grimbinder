import {
	partnerTruth,
	type SavantMode,
	type SavantStatement
} from '#lib/core/rules/savant/savant.ts';
import type { Probe } from './probe.ts';

export const probe: Probe = {
	id: 'partnerTruth',
	about:
		'The truth the other statement needs beside `kept` (as much of a statement as it reads, such as { "truth": "true" }) in `mode`; `assumed` for one the app cannot judge.',
	game: false,
	args: {
		kept: { kind: 'any' },
		mode: { kind: 'choice', of: ['one-each', 'both-true', 'both-false'] },
		assumed: { kind: 'boolean', optional: true }
	},
	run: (_input, { kept, mode, assumed }) =>
		partnerTruth(kept as SavantStatement, mode as SavantMode, assumed as boolean | undefined)
};
