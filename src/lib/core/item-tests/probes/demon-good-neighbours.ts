import { demonGoodNeighbours } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'demonGoodNeighbours',
	about: "Each Demon's nearest living good player each way, skipping the dead and the evil.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return demonGoodNeighbours(at.game, at.characters);
	}
};
