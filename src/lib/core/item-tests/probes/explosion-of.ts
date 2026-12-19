import { explosionOf } from '#lib/core/rules/day/explosion.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'explosionOf',
	about:
		"What executing `seat` sets off (the Boomdandy's): { characterId, survivors }, or null when nothing.",
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return explosionOf(at.game, seat as string, at.characters);
	}
};
