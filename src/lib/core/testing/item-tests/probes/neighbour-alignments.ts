import { neighbourAlignments } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'neighbourAlignments',
	about:
		"The alignments `character`'s player may take from a neighbour (the Cult Leader): { seatId, alignments }, or null.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return neighbourAlignments(at.game, character as string, at.characters);
	}
};
