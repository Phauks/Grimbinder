import { characterNominationPrompts } from '#lib/core/rules/day/nominations.ts';
import type { SeatId } from '#lib/core/model/types.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'characterNominationPrompts',
	about:
		'What characters\' abilities ask of `nomination` ({ "nominator": "@2", "nominee": "@imp" }): { kind, characterId, nominator, nominee }.',
	game: true,
	args: { nomination: { kind: 'any' } },
	run: (input, { nomination }) => {
		const at = gameOf(input);
		return characterNominationPrompts(
			at.game,
			nomination as { nominator: SeatId; nominee: SeatId },
			at.characters
		);
	}
};
