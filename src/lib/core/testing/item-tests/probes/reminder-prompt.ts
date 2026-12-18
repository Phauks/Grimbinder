import { reminderPrompt } from '#lib/core/rules/reminders/reminder-prompts.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'reminderPrompt',
	about:
		'What placing the reminder `label` of `character` prompts the Storyteller to do ("revive", "markDead", ...), or null.',
	game: true,
	args: { label: { kind: 'text' }, character: { kind: 'character', optional: true } },
	run: (input, { label, character }) => {
		const at = gameOf(input);
		return reminderPrompt(at.game, label as string, character as string | undefined, at.characters);
	}
};
