import { votesSecret } from '#lib/core/rules/day/voting-table.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'votesSecret',
	about: 'Whether votes are cast with eyes closed now (the Organ Grinder).',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return votesSecret(at.game, at.characters);
	}
};
