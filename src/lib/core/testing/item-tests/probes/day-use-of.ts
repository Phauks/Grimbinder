import { dayUseOf } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseOf',
	about: "`characterId`'s day ability, as its rules block gives it ({ who, kills, ... }), or null.",
	game: true,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => {
		const at = gameOf(input);
		return dayUseOf(at.game, characterId as string, at.characters);
	}
};
