import { tallyKills } from '#lib/core/rules/day/day-tally.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'tallyKills',
	about:
		"The deaths `character`'s day tally allows: { count, died, left, over }; null when its tally kills no one.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return tallyKills(at.game, character as string, at.characters) ?? null;
	}
};
