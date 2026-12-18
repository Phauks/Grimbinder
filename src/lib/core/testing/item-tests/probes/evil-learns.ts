import { evilLearns } from '#lib/core/rules/night/shown-to.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'evilLearns',
	about: "What `characterId`'s ability shows the evil players: { evil, marked?, named? }, or null.",
	game: true,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => {
		const at = gameOf(input);
		return evilLearns(at.game, characterId as string, at.characters);
	}
};
