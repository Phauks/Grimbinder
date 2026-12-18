import { blockThreshold } from '#lib/core/rules/day/voting.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'blockThreshold',
	about:
		"The day's elimination threshold in full: { alive, needed, ... }, with the players alive now.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return blockThreshold(at.game, at.characters);
	}
};
