import { reminderPrompt } from '#lib/core/rules/reminders/reminder-prompts.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'reminderPrompt',
	about:
		'What placing `characterId`\'s `label` reminder asks the Storyteller, such as "markDead"; null when nothing.',
	game: true,
	args: { label: { kind: 'text' }, characterId: { kind: 'character', optional: true } },
	run: (input, { label, characterId }) => {
		const at = gameOf(input);
		return (
			reminderPrompt(at.game, label as string, characterId as string | undefined, at.characters) ??
			null
		);
	}
};
