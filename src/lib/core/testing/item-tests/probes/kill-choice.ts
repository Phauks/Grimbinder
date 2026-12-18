import { killChoice } from '#lib/core/rules/night/chosen-kills.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'killChoice',
	about:
		'What `character` chooses to kill: "character" (names a character), "live-or-die", or null.',
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return killChoice(at.game, character as string, at.characters);
	}
};
