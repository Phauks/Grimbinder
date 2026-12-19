import { characterNominationPrompts } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'characterNominationPrompts',
	about:
		"What characters' abilities prompt the Storyteller for when `nominator` nominates `nominee`: { kind, characterId, ... }.",
	game: true,
	args: { nominator: { kind: 'seat' }, nominee: { kind: 'seat' } },
	run: (input, { nominator, nominee }) => {
		const at = gameOf(input);
		return characterNominationPrompts(
			at.game,
			{ nominator: nominator as string, nominee: nominee as string },
			at.characters
		);
	}
};
