import { effectNight } from '#lib/core/rules/reminders/reminder-effects.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'effectNight',
	about:
		'The night an effect picked now acts on, numbered as the day view numbers nights; `nightUnderway` while a night is in progress.',
	game: true,
	args: { nightUnderway: { kind: 'boolean' } },
	run: (input, { nightUnderway }) => effectNight(gameOf(input).game, nightUnderway as boolean)
};
