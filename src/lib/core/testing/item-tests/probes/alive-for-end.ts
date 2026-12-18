import { aliveForEnd } from '#lib/core/rules/game-end/game-end-helpers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'aliveForEnd',
	about: "Whether `seatId` counts as alive for the game's end.",
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return aliveForEnd(at.game, seatId as string, at.characters);
	}
};
