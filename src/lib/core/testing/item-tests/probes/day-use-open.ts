import { dayUseOpen } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseOpen',
	about: "Whether enough players are alive for `character`'s day ability to be used.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return dayUseOpen(at.game, character as string, at.characters);
	}
};
