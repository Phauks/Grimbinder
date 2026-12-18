import { dayTallyOf } from '#lib/core/rules/day/day-tally.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayTallyOf',
	about:
		"`characterId`'s day tally rule, while its ability is in play: { label, kills? }; null when it keeps none.",
	game: true,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => {
		const at = gameOf(input);
		return dayTallyOf(at.game, characterId as string, at.characters) ?? null;
	}
};
