import { starPass } from '#lib/core/rules/game-end/game-end.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'starPass',
	about:
		'When the Demon died by its own kill with a player to take it on: { characterId, heirs, preferred? }; else null.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return starPass(at.game, at.characters);
	}
};
