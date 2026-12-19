import type { Reminder } from '#lib/core/model/types.ts';
import { becomesOffer } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'becomesOffer',
	about:
		'The character change offered when `reminder` ({ characterId, label }) is placed on `seat` (or removed, `when`), such as a Minion becoming the Demon; null when none.',
	game: true,
	args: {
		seat: { kind: 'seat' },
		reminder: { kind: 'any' },
		when: { kind: 'choice', of: ['placed', 'removed'], optional: true }
	},
	run: (input, { seat, reminder, when }) => {
		const at = gameOf(input);
		return becomesOffer(
			at.game,
			seat as string,
			reminder as Reminder,
			at.characters,
			when as 'placed' | 'removed' | undefined
		);
	}
};
