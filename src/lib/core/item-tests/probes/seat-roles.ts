import { seatRoles } from '#lib/core/sync/seat-roles.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'seatRoles',
	about:
		"What each player's own device shows as their character, by seat: { characterId, ... }; a seat shown nothing is left out.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return seatRoles(at.game, at.characters);
	}
};
