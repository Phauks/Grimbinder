import { survivorsLackDemon } from '#lib/core/rules/day/explosion.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'survivorsLackDemon',
	about: 'Whether the seats `lives`, those left alive by an explosion, leave out every Demon.',
	game: true,
	args: { lives: { kind: 'seats' } },
	run: (input, { lives }) => {
		const at = gameOf(input);
		return survivorsLackDemon(at.game, lives as string[], at.characters);
	}
};
