import type { Night } from '#lib/core/model/overrides.ts';
import { wokeTonight } from '#lib/core/rules/night/woke-tonight.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'wokeTonight',
	about: 'Whether `seat` wakes on the `night` (first or other) for their own character.',
	game: true,
	args: { seat: { kind: 'seat' }, night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { seat, night }) => {
		const at = gameOf(input);
		return wokeTonight(at.game, seat as string, at.characters, night as Night);
	}
};
