import type { DayUseWho } from '#lib/core/data/parts/day-use.ts';
import { dayUseSuggestion } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseSuggestion',
	about:
		'The player today\'s log suggests `seatId`\'s day ability was used on, by `who` ("nominator", "nominee", "nominated"); null when none.',
	game: true,
	args: { seatId: { kind: 'seat' }, who: { kind: 'text' } },
	run: (input, { seatId, who }) => {
		const at = gameOf(input);
		return dayUseSuggestion(at.game, seatId as string, who as DayUseWho) ?? null;
	}
};
