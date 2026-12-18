import { stoppedWaking } from '#lib/core/rules/night/woke-tonight.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'stoppedWaking',
	about: 'Whether something stops `seatId` waking tonight.',
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return stoppedWaking(at.game, seatId as string, at.characters);
	}
};
