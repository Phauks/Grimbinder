import { executionOutcomes } from '#lib/core/rules/day/execution-outcome.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'executionOutcomes',
	about:
		"The abilities that may decide `nominee`'s execution now: { kind, characterId, seatId, works, problem? }.",
	game: true,
	args: { nominee: { kind: 'seat' } },
	run: (input, { nominee }) => {
		const at = gameOf(input);
		return executionOutcomes(at.game, nominee as string, at.characters);
	}
};
