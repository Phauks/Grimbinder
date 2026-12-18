import { livesWhileDead } from '#lib/core/rules/game-end/game-end-helpers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'livesWhileDead',
	about:
		"Whether `seat` is marked dead but still alive for the game's end (the Zombuul after its first death).",
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return livesWhileDead(at.game, seat as string, at.characters);
	}
};
