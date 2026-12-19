import { ruleCharacterUse } from '#lib/core/rules/game-end/contest.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'ruleCharacterUse',
	about:
		'What the day panel\'s row offers for rule character `character`: "anyone", "contest", or null.',
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return ruleCharacterUse(at.game, character as string, at.characters);
	}
};
