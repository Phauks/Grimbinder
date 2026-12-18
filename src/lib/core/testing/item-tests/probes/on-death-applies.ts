import type { DeathCause } from '#lib/core/model/types.ts';
import { onDeathApplies } from '#lib/core/rules/night/night-killers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'onDeathApplies',
	about:
		'Whether a death by `cause` sets off `trigger` (as `onDeathTrigger` gives it, such as { "by": "any", "night": true }).',
	game: true,
	args: { trigger: { kind: 'any' }, cause: { kind: 'text', optional: true } },
	run: (input, { trigger, cause }) => {
		const at = gameOf(input);
		return onDeathApplies(
			at.game,
			trigger as Parameters<typeof onDeathApplies>[1],
			cause as DeathCause | undefined,
			at.characters
		);
	}
};
