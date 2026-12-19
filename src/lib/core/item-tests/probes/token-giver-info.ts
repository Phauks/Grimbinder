import { tokenGiverInfo } from '#lib/core/rules/day/vote-weights.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'tokenGiverInfo',
	about:
		'What the player `to` learns of `from`, who gave them a vote token: { characterId, giver, alignments }, or null when they learn nothing.',
	game: true,
	args: { from: { kind: 'seat' }, to: { kind: 'seat' } },
	run: (input, { from, to }) => {
		const at = gameOf(input);
		return tokenGiverInfo(at.game, from as string, to as string, at.characters);
	}
};
