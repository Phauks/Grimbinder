import type { NightToday } from '#lib/core/rules/night/info/answer-groups.ts';
import { nightStepInfo } from '#lib/core/rules/night/info/steps.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightStepInfo',
	about:
		"What `character`'s night step works out for each player who wakes for it (or for `seats`): { kind: 'answer', answers } (each as `nightAnswer` gives it), { kind: 'picker', pickers } or { kind: 'death', checks }; `today` is { died, revived? }, the seats that died or were revived since the day began, and `night` picks a first-night answer; null when nothing is worked out.",
	game: true,
	args: {
		character: { kind: 'character' },
		seats: { kind: 'seats', optional: true },
		today: { kind: 'any', optional: true },
		night: { kind: 'choice', of: ['first', 'other'], optional: true },
		basis: { kind: 'seat', optional: true }
	},
	run: (input, { character, seats, today, night, basis }) => {
		const at = gameOf(input);
		return nightStepInfo(
			at.game,
			{ id: character as string },
			at.characters,
			seats as string[] | undefined,
			today as NightToday | undefined,
			night as 'first' | 'other' | undefined,
			basis as string | undefined
		);
	}
};
