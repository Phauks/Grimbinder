import { madAsChoice } from '#lib/core/rules/abilities/mad-as.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'madAsChoice',
	about:
		'Whom `by` may make a player mad as: { types, partners, tokens, token? }, the latest token marked; null when it makes no one mad.',
	game: true,
	args: { by: { kind: 'character' } },
	run: (input, { by }) => {
		const at = gameOf(input);
		return madAsChoice(at.game, by as string, at.characters);
	}
};
