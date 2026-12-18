import { onDeathTrigger } from '#lib/core/rules/night/night-killers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'onDeathTrigger',
	about: "What sets off `character`'s ability when they die ({ by, night?, ... }), or null.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return onDeathTrigger(at.game, character as string, at.characters);
	}
};
