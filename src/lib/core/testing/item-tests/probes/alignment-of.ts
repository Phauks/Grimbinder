import { alignmentOf } from '#lib/core/model/selectors.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'alignmentOf',
	about: 'The alignment of `seat` now ("good" or "evil"), or null.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return alignmentOf(at.game, seat as string);
	}
};
