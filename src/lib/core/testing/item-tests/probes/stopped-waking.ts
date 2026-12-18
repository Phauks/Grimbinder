import { stoppedWaking } from '#lib/core/rules/night/woke-tonight.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'stoppedWaking',
	about: 'Whether something stops `seat` waking tonight.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return stoppedWaking(at.game, seat as string, at.characters);
	}
};
