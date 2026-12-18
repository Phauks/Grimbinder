import { gameEnds, promptable } from '#lib/core/rules/game-end/game-end.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'promptable',
	about:
		'The ways the game has ended now that nothing holds, so the app may offer them: each in full (winner, rule, characterId).',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return promptable(gameEnds(at.game, at.characters));
	}
};
