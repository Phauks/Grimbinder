import { remindersEndingAt, type DayTurn } from '#lib/core/rules/reminders/reminder-ends.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'remindersEndingAt',
	about:
		'The ids of the reminders on the board that come off at `turn` (dawn or dusk), in seating order.',
	game: true,
	args: { turn: { kind: 'choice', of: ['dawn', 'dusk'] } },
	run: (input, { turn }) => {
		const at = gameOf(input);
		return remindersEndingAt(at.game, turn as DayTurn, at.characters);
	}
};
