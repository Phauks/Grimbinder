import { characterNominationPrompts } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'characterNominationPrompts',
	about:
		"What characters' abilities ask of the Storyteller when `nominator` nominates `nominee`: { kind, characterId, ... }; [] when nothing.",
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
