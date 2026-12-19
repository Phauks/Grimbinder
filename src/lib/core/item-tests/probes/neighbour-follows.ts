import { replay } from '#lib/core/engine/index.ts';
import { neighbourFollows } from '#lib/core/rules/reminders/reminder-movement.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'neighbourFollows',
	about:
		"The reminders that mark a character's neighbours (the No Dashii's Poisoned) and should follow to new neighbours after the last step: { reminderId, fromSeatId, toSeatId, reminder }.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		const { log } = at.session;
		const before = replay({ entries: log.entries, cursor: log.cursor - 1 });
		return neighbourFollows(before, at.game, at.characters);
	}
};
