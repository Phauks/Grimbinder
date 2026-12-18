import { dayUseOf } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseOf',
	about:
		"`characterId`'s whole day ability rule (who, kills, spentToken, answer...); null when none.",
	game: true,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => {
		const at = gameOf(input);
		return dayUseOf(at.game, characterId as string, at.characters);
	}
};
