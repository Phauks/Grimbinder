import { wokeTonight } from '#lib/core/rules/night/woke-tonight.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'wokeTonight',
	about: "Whether `seatId`'s character wakes on the `night` (first or other), as things stand.",
	game: true,
	args: { seatId: { kind: 'seat' }, night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { seatId, night }) => {
		const at = gameOf(input);
		return wokeTonight(at.game, seatId as string, at.characters, night as 'first' | 'other');
	}
};
