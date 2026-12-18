import { dayUseDeath } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseDeath',
	about:
		'Whether `characterId`\'s day ability used on `target` kills them: "dies", "maybe" (a registration decides) or "no".',
	game: true,
	args: { characterId: { kind: 'character' }, target: { kind: 'seat' } },
	run: (input, { characterId, target }) => {
		const at = gameOf(input);
		return dayUseDeath(at.game, characterId as string, target as string, at.characters);
	}
};
