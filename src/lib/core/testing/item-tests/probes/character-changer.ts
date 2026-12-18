import { characterChanger } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'characterChanger',
	about:
		"The seat whose `characterId` may change a player's character tonight (the Summoner on its night), or null.",
	game: true,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => {
		const at = gameOf(input);
		return characterChanger(at.game, characterId as string, at.characters);
	}
};
