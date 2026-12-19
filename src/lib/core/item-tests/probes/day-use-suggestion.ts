import type { DayUseWho } from '#lib/core/data/character-rules.ts';
import { dayUseSuggestion } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseSuggestion',
	about:
		'The seat today\'s nominations suggest `seat`\'s day ability is used on, for `who` ("nominee", "nominator", "nominated"), or null.',
	game: true,
	args: { seat: { kind: 'seat' }, who: { kind: 'text' } },
	run: (input, { seat, who }) => {
		const at = gameOf(input);
		return dayUseSuggestion(at.game, seat as string, who as DayUseWho);
	}
};
