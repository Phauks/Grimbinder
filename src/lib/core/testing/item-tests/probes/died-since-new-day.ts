import { diedSinceNewDay } from '#lib/core/rules/night/night-numbers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'diedSinceNewDay',
	about: 'The seats that died since the latest New day, read from the game log.',
	game: true,
	args: {},
	run: (input) => diedSinceNewDay(gameOf(input).session.log.entries.flatMap((e) => e.events))
};
