import { liveOrDieChosen } from '#lib/core/rules/night/chosen-kills.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'liveOrDieChosen',
	about: 'The seats `character` chose to live or die, in the order of its reminders.',
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return liveOrDieChosen(at.game, character as string, at.characters);
	}
};
