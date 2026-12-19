import { quietLeft } from '#lib/core/rules/day/quiet-start.ts';
import type { Probe } from './probe.ts';

export const probe: Probe = {
	id: 'quietLeft',
	about:
		'The milliseconds of a quiet start `rule` ({ "seconds": 120 }) left once `elapsedMs` of the day have passed.',
	game: false,
	args: { rule: { kind: 'any' }, elapsedMs: { kind: 'number' } },
	run: (_input, { rule, elapsedMs }) => quietLeft(rule as { seconds: number }, elapsedMs as number)
};
