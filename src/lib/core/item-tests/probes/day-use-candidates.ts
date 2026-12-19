import { dayUseCandidates } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseCandidates',
	about: "The seats that may use `character`'s day ability now, when anyone may (the Doomsayer's).",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return dayUseCandidates(at.game, character as string, at.characters);
	}
};
