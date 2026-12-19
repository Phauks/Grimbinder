import { appliedEntries, changedCharacters, diedToday } from '#lib/core/engine/index.ts';
import { boardNightSteps } from '#lib/core/rules/night/board-steps.ts';
import { revivedSinceNewDay } from '#lib/core/rules/night/night-numbers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'boardNightSteps',
	about:
		"The board's night steps on the `first` or `other` nights, in full (id, character, info, notes, gained, storytellerAbility...), with today's changes, deaths and revivals from the log, as the board passes them.",
	game: true,
	args: { night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { night }) => {
		const at = gameOf(input);
		const log = at.session.log;
		return boardNightSteps(at.game, at.characters, night as 'first' | 'other', input.data, {
			changes: changedCharacters(log, at.game),
			died: diedToday(log, at.game),
			revived: [...revivedSinceNewDay(appliedEntries(log).flatMap((e) => e.events))]
		});
	}
};
