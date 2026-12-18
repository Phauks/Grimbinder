import { remindersEndingAt, type DayTurn } from '#lib/core/rules/reminders/reminder-ends.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'remindersEndingAt',
	about: 'The ids of the reminders that come off at `turn` ("dusk" or "dawn") now.',
	game: true,
	args: { turn: { kind: 'text' } },
	run: (input, { turn }) => {
		const at = gameOf(input);
		return remindersEndingAt(at.game, turn as DayTurn, at.characters);
	}
};
