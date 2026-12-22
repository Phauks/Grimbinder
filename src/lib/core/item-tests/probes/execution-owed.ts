import { executionOwed } from '#lib/core/rules/day/execution-limit.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'executionOwed',
	about:
		'Whether a reminder gives today more executions than usual and one is still to come (the Trouble Maker).',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return executionOwed(at.game, at.characters);
	}
};
