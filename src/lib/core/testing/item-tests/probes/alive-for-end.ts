import { aliveForEnd } from '#lib/core/rules/game-end/game-end-helpers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'aliveForEnd',
	about:
		'Whether `seat` counts as alive for how the game ends now: a dead player who lives on counts, one dying with its host does not.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return aliveForEnd(at.game, seat as string, at.characters);
	}
};
