import { dispatch, type Command } from '#lib/core/engine/index.ts';
import { gameOf, type Probe } from './probe.ts';

/** The warning codes the engine would give `command`, without taking it. */
export const probe: Probe = {
	id: 'warned',
	about:
		'The warning codes the engine would give `command` now (the game is not changed); fails when the engine refuses it.',
	game: true,
	args: { command: { kind: 'any' } },
	run: (input, { command }) => {
		const at = gameOf(input);
		const result = dispatch(at.session, command as Command, at.ctx);
		if (!result.ok)
			throw new Error(`${(command as Command).type} refused: ${result.error.message}`);
		return result.warnings.map((w) => w.code);
	}
};
