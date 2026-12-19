import { believedDemon } from '#lib/core/rules/night/evil-info.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'believedDemon',
	about: 'The Demon `seat` believes they are, or null.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return believedDemon(at.game, seat as string, at.characters);
	}
};
