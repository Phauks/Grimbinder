import { livesWhileDead } from '#lib/core/rules/game-end/game-end-helpers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'livesWhileDead',
	about:
		"Whether `seatId` is marked dead but still alive for the game's end (the Zombuul after its first death).",
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return livesWhileDead(at.game, seatId as string, at.characters);
	}
};
