import { isExecution } from '#lib/core/rules/abilities/death-causes.ts';
import type { DeathCause } from '#lib/core/model/types.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'isExecution',
	about: 'Whether a death by `cause` counts as an execution in this game.',
	game: true,
	args: { cause: { kind: 'text' } },
	run: (input, { cause }) => {
		const at = gameOf(input);
		return isExecution(at.game, cause as DeathCause, at.characters);
	}
};
