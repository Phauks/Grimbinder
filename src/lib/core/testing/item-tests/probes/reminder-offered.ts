import type { Reminder } from '#lib/core/model/types.ts';
import { reminderOffered } from '#lib/core/rules/reminders/reminder-targets.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'reminderOffered',
	about: 'Whether the app offers `reminder` ({ characterId, label }) to place now.',
	game: true,
	args: { reminder: { kind: 'any' } },
	run: (input, { reminder }) => {
		const at = gameOf(input);
		return reminderOffered(at.game, reminder as Reminder, at.characters);
	}
};
