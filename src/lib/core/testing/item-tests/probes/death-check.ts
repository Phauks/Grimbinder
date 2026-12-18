import { deathCheck } from '#lib/core/rules/night/night-deaths.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'deathCheck',
	about:
		"What `seat` waking as `character` must choose for its own death check tonight, such as { needs: 'player-character' }; null when it has none.",
	game: true,
	args: { seat: { kind: 'seat' }, character: { kind: 'character' } },
	run: (input, { seat, character }) => {
		const at = gameOf(input);
		return deathCheck(at.game, seat as string, character as string, at.characters);
	}
};
