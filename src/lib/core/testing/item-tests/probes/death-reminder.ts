import type { DeathCause } from '#lib/core/model/types.ts';
import { deathReminder } from '#lib/core/rules/abilities/first-death.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'deathReminder',
	about:
		"The reminder `seatId`'s death by `cause` puts on the board ({ characterId, label, chosen? }); null when none.",
	game: true,
	args: { seatId: { kind: 'seat' }, cause: { kind: 'text', optional: true } },
	run: (input, { seatId, cause }) => {
		const at = gameOf(input);
		return deathReminder(at.game, seatId as string, cause as DeathCause | undefined, at.characters);
	}
};
