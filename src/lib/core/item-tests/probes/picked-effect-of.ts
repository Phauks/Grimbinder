import type { Reminder } from '#lib/core/model/types.ts';
import { pickedEffectOf } from '#lib/core/rules/reminders/reminder-effects.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'pickedEffectOf',
	about:
		'The effect the Storyteller picks for `reminder` ({ characterId, label }) when it is placed: its token and the `effects` offered; null when it has none.',
	game: true,
	args: { reminder: { kind: 'any' } },
	run: (input, { reminder }) => {
		const at = gameOf(input);
		return pickedEffectOf(at.game, reminder as Reminder, at.characters);
	}
};
