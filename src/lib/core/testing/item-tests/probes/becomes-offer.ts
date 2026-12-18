import type { Reminder } from '#lib/core/model/types.ts';
import { becomesOffer } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'becomesOffer',
	about:
		'The character change `reminder` ({ characterId, label }) offers on `seatId` when `placed` (or `removed`): { into, seatId, characterId, ... }, or null.',
	game: true,
	args: {
		seatId: { kind: 'seat' },
		reminder: { kind: 'any' },
		when: { kind: 'choice', of: ['placed', 'removed'], optional: true }
	},
	run: (input, { seatId, reminder, when }) => {
		const at = gameOf(input);
		return becomesOffer(
			at.game,
			seatId as string,
			reminder as Pick<Reminder, 'characterId' | 'label'>,
			at.characters,
			when as 'placed' | 'removed' | undefined
		);
	}
};
