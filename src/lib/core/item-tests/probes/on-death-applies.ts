import type { DeathCause } from '#lib/core/model/types.ts';
import {
	onDeathApplies,
	onDeathTrigger,
	type KillBy
} from '#lib/core/rules/night/night-killers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'onDeathApplies',
	about:
		'Whether a death by `cause` ("demon", "execution", a character; none counts too) sets off `character`\'s ability on death (its `onDeathTrigger`), or a `trigger` ({ by, night? }) given as is; null when the character has none.',
	game: true,
	args: {
		character: { kind: 'character', optional: true },
		trigger: { kind: 'any', optional: true },
		cause: { kind: 'text', optional: true }
	},
	run: (input, { character, trigger, cause }) => {
		const at = gameOf(input);
		const used =
			(trigger as { by: KillBy | 'any'; night?: true } | undefined) ??
			(character === undefined
				? undefined
				: onDeathTrigger(at.game, character as string, at.characters));
		if (!used) return null;
		return onDeathApplies(at.game, used, cause as DeathCause | undefined, at.characters);
	}
};
