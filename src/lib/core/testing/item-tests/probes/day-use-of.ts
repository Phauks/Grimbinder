import { dayUseOf } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseOf',
	about:
		"`character`'s day ability in the game (its `dayUse`), such as { spentToken }; null when none.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return dayUseOf(at.game, character as string, at.characters);
	}
};
