import { dayReminders, dayStateFromGame } from '#lib/core/rules/day/day-reminders.ts';
import { renderReminder } from '../../plain-text.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayReminders',
	about:
		"The day view's reminders now, as { group, characterId, text, target? }, the text written out with [badges]; `character` keeps only its own.",
	game: true,
	args: { character: { kind: 'character', optional: true } },
	run: (input, { character }) => {
		const at = gameOf(input);
		const state = dayStateFromGame(
			at.game,
			(id) => at.characters.get(id),
			undefined,
			at.characters
		);
		return dayReminders(state)
			.groups.flatMap((g) => g.reminders)
			.filter((r) => character === undefined || r.characterId === character)
			.map((r) => ({
				group: r.group,
				characterId: r.characterId,
				text: renderReminder(r.segments),
				...(r.target ? { target: r.target } : {})
			}));
	}
};
