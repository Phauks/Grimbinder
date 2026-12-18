import { dayClaim } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayClaim',
	about:
		'What `character`\'s player claims by day in the game (its `dayClaim`), such as "statement"; null when nothing.',
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return dayClaim(at.game, character as string, at.characters);
	}
};
