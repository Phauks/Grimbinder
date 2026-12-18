import { aliveNeighbours } from '#lib/core/model/selectors.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'aliveNeighbours',
	about: "`seat`'s nearest living neighbours, as seats.",
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return aliveNeighbours(at.game, seat as string, at.characters);
	}
};
