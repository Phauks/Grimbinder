import { setupAlignmentTasks } from '#lib/core/rules/setup/setup-alignment.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'setupAlignmentTasks',
	about:
		"Each setup alignment change in play (the Bounty Hunter's evil Townsfolk): { characterId, type, alignment, count, seats, done }.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return setupAlignmentTasks(at.game, at.characters);
	}
};
