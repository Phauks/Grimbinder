import { killChoice } from '#lib/core/rules/night/chosen-kills.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'killChoice',
	about:
		'What `character`\'s kill has chosen: "character" (a character is named) or "live-or-die" (the chosen choose), or null.',
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return killChoice(at.game, character as string, at.characters);
	}
};
