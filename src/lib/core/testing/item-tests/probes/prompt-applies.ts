import type { ReminderPrompt } from '#lib/core/data/character-rules.ts';
import { promptApplies } from '#lib/core/rules/reminders/reminder-prompts.ts';
import type { Probe } from './probe.ts';

export const probe: Probe = {
	id: 'promptApplies',
	about: 'Whether a reminder `prompt` ("markDead", ...) is asked for a seat that is `dead` or not.',
	game: false,
	args: { prompt: { kind: 'text' }, dead: { kind: 'boolean' } },
	run: (_input, { prompt, dead }) => promptApplies(prompt as ReminderPrompt, dead as boolean)
};
