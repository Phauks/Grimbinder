import { isDayUseAlly } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'isDayUseAlly',
	about:
		"Whether `target` is alive and of `seat`'s alignment, so a day ability used by `seat` may choose them (the Doomsayer's).",
	game: true,
	args: { seat: { kind: 'seat' }, target: { kind: 'seat' } },
	run: (input, { seat, target }) =>
		isDayUseAlly(gameOf(input).game, seat as string, target as string)
};
