import { tallyKills } from '#lib/core/rules/day/day-tally.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'tallyKills',
	about:
		"The deaths `characterId`'s day tally allows: { count, died, left, over }; null when its tally kills no one.",
	game: true,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => {
		const at = gameOf(input);
		return tallyKills(at.game, characterId as string, at.characters) ?? null;
	}
};
