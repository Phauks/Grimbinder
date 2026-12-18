import { contestChoosers } from '#lib/core/rules/game-end/contest.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'contestChoosers',
	about: "The seats who choose the other player of `character`'s contest, in seating order.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return contestChoosers(at.game, character as string, at.characters);
	}
};
