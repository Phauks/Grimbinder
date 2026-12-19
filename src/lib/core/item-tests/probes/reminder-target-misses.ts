import type { Reminder } from '#lib/core/model/types.ts';
import { reminderTargetMisses } from '#lib/core/rules/reminders/reminder-targets.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'reminderTargetMisses',
	about:
		'Why `reminder` ({ characterId, label }) may not go on `seat` now, by code; [] when it may.',
	game: true,
	args: { reminder: { kind: 'any' }, seat: { kind: 'seat' } },
	run: (input, { reminder, seat }) => {
		const at = gameOf(input);
		return reminderTargetMisses(
			at.game,
			reminder as Reminder,
			seat as string,
			at.characters,
			at.pastPicks()
		);
	}
};
