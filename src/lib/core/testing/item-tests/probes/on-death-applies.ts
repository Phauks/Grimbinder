import type { DeathCause } from '#lib/core/model/types.ts';
import { onDeathApplies, onDeathTrigger } from '#lib/core/rules/night/night-killers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'onDeathApplies',
	about:
		"Whether `character`'s on-death trigger (`onDeathTrigger`) is set off by a death by `cause`; null when it has none.",
	game: true,
	args: { character: { kind: 'character' }, cause: { kind: 'text', optional: true } },
	run: (input, { character, cause }) => {
		const at = gameOf(input);
		const trigger = onDeathTrigger(at.game, character as string, at.characters);
		return trigger
			? onDeathApplies(at.game, trigger, cause as DeathCause | undefined, at.characters)
			: null;
	}
};
