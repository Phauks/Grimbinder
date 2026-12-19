import { quietStartRule } from '#lib/core/rules/day/quiet-start.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'quietStartRule',
	about:
		"The quiet start of each day in play (the Buddhist's): { characterId, seconds, players }, or null.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return quietStartRule(at.game, at.characters);
	}
};
