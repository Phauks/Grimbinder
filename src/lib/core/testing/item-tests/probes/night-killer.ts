import { nightKiller } from '#lib/core/rules/night/night-killers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightKiller',
	about: 'How `character` kills at night (its `kills` rule), or null when its choice kills no one.',
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return nightKiller(at.game, character as string, at.characters);
	}
};
