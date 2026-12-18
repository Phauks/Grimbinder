import type { Reminder } from '#lib/core/model/types.ts';
import { reminderTargets } from '#lib/core/rules/reminders/reminder-targets.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'reminderTargets',
	about: 'Each seat `reminder` ({ characterId, label }) may go on, and why not where it may not.',
	game: true,
	args: { reminder: { kind: 'any' } },
	run: (input, { reminder }) => {
		const at = gameOf(input);
		return reminderTargets(at.game, reminder as Reminder, at.characters);
	}
};
