import type { DayUseWho } from '#lib/core/data/parts/day-use.ts';
import { dayUseSuggestion } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseSuggestion',
	about:
		'The seat today\'s nominations suggest `seat`\'s day ability is used on, by `who` ("nominator", "nominee", "nominated"); null when none.',
	game: true,
	args: { seat: { kind: 'seat' }, who: { kind: 'text' } },
	run: (input, { seat, who }) =>
		dayUseSuggestion(gameOf(input).game, seat as string, who as DayUseWho)
};
