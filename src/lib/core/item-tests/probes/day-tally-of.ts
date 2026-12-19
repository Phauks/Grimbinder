import { dayTallyOf } from '#lib/core/rules/day/day-tally.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayTallyOf',
	about:
		"`character`'s day tally rule, while its ability is in play: { label, kills? }; null when it keeps none.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return dayTallyOf(at.game, character as string, at.characters) ?? null;
	}
};
