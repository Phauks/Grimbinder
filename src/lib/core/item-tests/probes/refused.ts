import { dispatch, type Command } from '#lib/core/engine/index.ts';
import { gameOf, type Probe } from './probe.ts';

/** The code the engine refuses a command with, or null when it would take it. */
export const probe: Probe = {
	id: 'refused',
	about:
		'The code the engine refuses `command` with now (the game is not changed), or null when it would take it.',
	game: true,
	args: { command: { kind: 'any' } },
	run: (input, { command }) => {
		const at = gameOf(input);
		const result = dispatch(at.session, command as Command, at.ctx);
		return result.ok ? null : result.error.code;
	}
};
