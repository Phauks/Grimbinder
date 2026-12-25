import { joinsWinners } from '#lib/core/rules/game-end/end-reason.ts';
import type { Alignment } from '#lib/core/data/types.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'joinsWinners',
	about:
		'The players who may win with `winner` though not on that team, if the Storyteller judges so.',
	game: true,
	args: { winner: { kind: 'text' } },
	run: (input, { winner }) => {
		const at = gameOf(input);
		return joinsWinners(at.game, at.characters, winner as Alignment);
	}
};
