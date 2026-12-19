import { contestOpponents } from '#lib/core/rules/game-end/contest.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'contestOpponents',
	about:
		"The seats `chooser` may pick as the other player of `character`'s contest, in seating order.",
	game: true,
	args: { character: { kind: 'character' }, chooser: { kind: 'seat' } },
	run: (input, { character, chooser }) => {
		const at = gameOf(input);
		return contestOpponents(at.game, character as string, chooser as string, at.characters);
	}
};
