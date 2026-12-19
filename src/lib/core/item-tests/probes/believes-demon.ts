import { believesDemon } from '#lib/core/rules/night/evil-info.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'believesDemon',
	about: 'Whether `seat` believes they are the Demon.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return believesDemon(at.game, seat as string, at.characters);
	}
};
