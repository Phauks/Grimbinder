import { wokeTonight } from '#lib/core/rules/night/woke-tonight.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'wokeTonight',
	about: "Whether `seat` wakes for its own character's ability on the `night` (first or other).",
	game: true,
	args: { seat: { kind: 'seat' }, night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { seat, night }) => {
		const at = gameOf(input);
		return wokeTonight(at.game, seat as string, at.characters, night as 'first' | 'other');
	}
};
