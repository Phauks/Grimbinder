import type { Reminder } from '#lib/core/model/types.ts';
import { becomesOffer } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'becomesOffer',
	about:
		'The change the app offers when `reminder` ({ characterId, label }) is placed on `seat` (or `when` it is removed): { into, seatId, characterId, alignment? }; null when none.',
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
