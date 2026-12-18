import { onDeathTrigger } from '#lib/core/rules/night/night-killers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'onDeathTrigger',
	about:
		"What sets off `characterId`'s ability when it dies: { by, night?, places?, placesOn? }, or null.",
	game: true,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => {
		const at = gameOf(input);
		return onDeathTrigger(at.game, characterId as string, at.characters);
	}
};
