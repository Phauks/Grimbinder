import { executionOutcomes } from '#lib/core/rules/day/execution-outcome.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'executionOutcomes',
	about:
		'The outcomes the Execution dialog offers for executing `nominee`: { kind, characterId, problem?, ... }, problem saying why it may not apply.',
	game: true,
	args: { nominee: { kind: 'seat' } },
	run: (input, { nominee }) => {
		const at = gameOf(input);
		return executionOutcomes(at.game, nominee as string, at.characters);
	}
};
