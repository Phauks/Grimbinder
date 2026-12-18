import type { Reminder } from '#lib/core/model/types.ts';
import { becomesOffer } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'becomesOffer',
	about:
		'What placing (or, with `when` "removed", removing) `reminder` ({ characterId, label }) on `seat` offers to change: { into, seatId, characterId, alignment? }, or null.',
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
