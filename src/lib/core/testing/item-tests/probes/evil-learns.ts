import { evilLearns } from '#lib/core/rules/night/shown-to.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'evilLearns',
	about: "What `character`'s ability shows the evil players: { evil, marked?, named? }, or null.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return evilLearns(at.game, character as string, at.characters);
	}
};
