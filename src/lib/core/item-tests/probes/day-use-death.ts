import { dayUseDeath } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseDeath',
	about:
		'Whether `character`\'s day ability used on `target` kills them: "dies", "maybe" (a registration decides) or "no".',
	game: true,
	args: { character: { kind: 'character' }, target: { kind: 'seat' } },
	run: (input, { character, target }) => {
		const at = gameOf(input);
		return dayUseDeath(at.game, character as string, target as string, at.characters);
	}
};
