import { setupReminders } from '#lib/core/rules/setup/setup-reminders.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'setupReminders',
	about:
		'The reminders the Storyteller places at setup for the cast: { characterId, label, seatId?, candidates }; `character` keeps only its own.',
	game: true,
	args: { character: { kind: 'character', optional: true } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return setupReminders(at.game, at.characters).filter(
			(r) => character === undefined || r.characterId === character
		);
	}
};
