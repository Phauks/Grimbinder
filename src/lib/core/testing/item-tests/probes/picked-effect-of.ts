import type { Reminder } from '#lib/core/model/types.ts';
import { pickedEffectOf } from '#lib/core/rules/reminders/reminder-effects.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'pickedEffectOf',
	about:
		'The effects the Storyteller may pick for `reminder` ({ characterId, label }): { token, effects }, or null when it has none.',
	game: true,
	args: { reminder: { kind: 'any' } },
	run: (input, { reminder }) => {
		const at = gameOf(input);
		return pickedEffectOf(at.game, reminder as Reminder, at.characters);
	}
};
