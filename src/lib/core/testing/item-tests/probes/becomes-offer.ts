import type { Reminder } from '#lib/core/model/types.ts';
import { becomesOffer } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'becomesOffer',
	about:
		'The change `reminder` ({ characterId, label }) on `seat` offers when it is placed, or `when` "removed": { into, seatId, characterId }; null for none.',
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
			reminder as Pick<Reminder, 'characterId' | 'label'>,
			at.characters,
			when as 'placed' | 'removed' | undefined
		);
	}
};
