import type { DeathCause } from '#lib/core/model/types.ts';
import { onDeathApplies, onDeathTrigger } from '#lib/core/rules/night/night-killers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'onDeathApplies',
	about:
		'Whether a death by `cause` ("demon", "execution", a character) sets off `character`\'s ability on death (its `onDeathTrigger`); null when it has none.',
	game: true,
	args: { character: { kind: 'character' }, cause: { kind: 'text' } },
	run: (input, { character, cause }) => {
		const at = gameOf(input);
		const trigger = onDeathTrigger(at.game, character as string, at.characters);
		return trigger ? onDeathApplies(at.game, trigger, cause as DeathCause, at.characters) : null;
	}
};
