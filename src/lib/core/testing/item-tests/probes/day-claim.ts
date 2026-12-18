import { dayClaim } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayClaim',
	about: 'What `characterId`\'s day claim asks of the Storyteller (such as "statements"), or null.',
	game: true,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => {
		const at = gameOf(input);
		return dayClaim(at.game, characterId as string, at.characters);
	}
};
