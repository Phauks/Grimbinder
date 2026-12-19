import { promptApplies } from '#lib/core/rules/reminders/reminder-prompts.ts';
import type { Probe } from './probe.ts';

export const probe: Probe = {
	id: 'promptApplies',
	about:
		"Whether a reminder's `prompt` (markDead, revive) applies to a seat that is `dead` or not.",
	game: false,
	args: { prompt: { kind: 'text' }, dead: { kind: 'boolean' } },
	run: (_input, { prompt, dead }) =>
		promptApplies(prompt as Parameters<typeof promptApplies>[0], dead as boolean)
};
