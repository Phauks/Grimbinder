import type { Reminder } from '#lib/core/model/types.ts';
import { neighbourSeats } from '#lib/core/rules/reminders/reminder-targets.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'neighbourSeats',
	about:
		'The seats `reminder` ({ characterId, label }) may go on by its neighbour rule, or null when it has none.',
	game: true,
	args: { reminder: { kind: 'any' } },
	run: (input, { reminder }) => {
		const at = gameOf(input);
		return neighbourSeats(at.game, reminder as Reminder, at.characters) ?? null;
	}
};
