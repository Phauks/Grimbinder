import { dayUseDeath } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseDeath',
	about:
		"Whether `target` dies when `characterId`'s killing day ability is used on them: dies, maybe or no.",
	game: true,
	args: { characterId: { kind: 'character' }, target: { kind: 'seat' } },
	run: (input, { characterId, target }) => {
		const at = gameOf(input);
		return dayUseDeath(at.game, characterId as string, target as string, at.characters);
	}
};
