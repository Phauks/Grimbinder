import { savantSituation } from '#lib/core/rules/savant/savant.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'savantSituation',
	about:
		'The Savant-style pair rule for `seatId` today: { mode } (one-each, both-true or both-false) and why, when impaired or lied to.',
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return savantSituation(at.game, seatId as string, at.characters);
	}
};
