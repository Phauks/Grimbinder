import type { Reminder } from '#lib/core/model/types.ts';
import { neighbourSeats } from '#lib/core/rules/reminders/reminder-targets.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'neighbourSeats',
	about:
		"The seats a neighbour-marking `reminder` ({ characterId, label }) belongs on now (the No Dashii's nearest Townsfolk), or null when it marks no neighbours.",
	game: true,
	args: { reminder: { kind: 'any' } },
	run: (input, { reminder }) => {
		const at = gameOf(input);
		return neighbourSeats(at.game, reminder as Reminder, at.characters);
	}
};
