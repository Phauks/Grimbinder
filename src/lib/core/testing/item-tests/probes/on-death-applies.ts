import type { DeathCause } from '#lib/core/model/types.ts';
import { onDeathApplies, type KillBy } from '#lib/core/rules/night/night-killers.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'onDeathApplies',
	about:
		'Whether a death of this `cause` sets off an on-death `trigger` ({ by, night? }, as `onDeathTrigger` answers); a death with no cause counts.',
	game: true,
	args: { trigger: { kind: 'any' }, cause: { kind: 'text', optional: true } },
	run: (input, { trigger, cause }) => {
		const at = gameOf(input);
		return onDeathApplies(
			at.game,
			trigger as { by: KillBy | 'any'; night?: true },
			cause as DeathCause | undefined,
			at.characters
		);
	}
};
