import { contestWinner } from '#lib/core/rules/game-end/contest.ts';
import { gameOf, type Probe } from './probe.ts';

type Side = { seatId: string; votes: number };

export const probe: Probe = {
	id: 'contestWinner',
	about:
		"The team that wins `character`'s contest between `a` and `b`, each { seatId, votes }; null when it has no contest.",
	game: true,
	args: { character: { kind: 'character' }, a: { kind: 'any' }, b: { kind: 'any' } },
	run: (input, { character, a, b }) => {
		const at = gameOf(input);
		return contestWinner(at.game, character as string, a as Side, b as Side, at.characters);
	}
};
