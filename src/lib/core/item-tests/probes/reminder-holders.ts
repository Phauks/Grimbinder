import { reminderHolders } from '#lib/core/rules/abilities/borrowed-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'reminderHolders',
	about:
		"The seats that hold each character's reminders now, by character id: its own seat and any seat holding its ability.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return reminderHolders(at.game, at.characters);
	}
};
