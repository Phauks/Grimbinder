import { alignmentOf } from '#lib/core/model/selectors.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'alignmentOf',
	about: 'The seat\'s alignment now ("good" or "evil"), with any override; null when unknown.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => alignmentOf(gameOf(input).game, seat as string)
};
