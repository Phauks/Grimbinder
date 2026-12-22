import { KEPT_FROM } from '#lib/core/data/parts/keeps-from.ts';
import { keptFrom } from '#lib/core/rules/day/kept-from.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'keptFrom',
	about:
		'What a reminder keeps `seat` from in the day: "speaking", "voting", "nominating", "nominated", "dying".',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return KEPT_FROM.filter(
			(what) => keptFrom(at.game, seat as string, what, at.characters) !== undefined
		);
	}
};
