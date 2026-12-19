import type { Probe } from './probe.ts';

/** The warning codes the engine gave for the last step. */
export const probe: Probe = {
	id: 'warnings',
	about: 'The warning codes the engine gave for the last step, such as "jinxed-ability".',
	game: true,
	args: {},
	run: (input) => input.warnings ?? []
};
