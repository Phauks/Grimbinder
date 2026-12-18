import type { DeathCause } from '#lib/core/model/types.ts';
import { survivesFirstDeath } from '#lib/core/rules/abilities/first-death.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'survivesFirstDeath',
	about:
		"The ability that stops `seatId`'s death by `cause`, when it is their first and the ability works; null when none.",
	game: true,
	args: { seatId: { kind: 'seat' }, cause: { kind: 'text', optional: true } },
	run: (input, { seatId, cause }) => {
		const at = gameOf(input);
		return survivesFirstDeath(
			at.game,
			seatId as string,
			cause as DeathCause | undefined,
			at.characters
		);
	}
};
