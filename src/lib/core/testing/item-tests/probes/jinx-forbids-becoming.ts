import { jinxForbidsBecoming } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'jinxForbidsBecoming',
	about:
		'The character in play whose jinx forbids `seat` becoming `character` now, or null when none does.',
	game: true,
	args: { seat: { kind: 'seat' }, character: { kind: 'character' } },
	run: (input, { seat, character }) => {
		const at = gameOf(input);
		return jinxForbidsBecoming(at.game, seat as string, character as string, at.characters);
	}
};
