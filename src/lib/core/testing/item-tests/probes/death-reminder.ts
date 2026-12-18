import type { DeathCause } from '#lib/core/model/types.ts';
import { deathReminder } from '#lib/core/rules/abilities/first-death.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'deathReminder',
	about:
		'The reminder the app offers to place when `seat` dies by `cause`: { characterId, label }; null when none.',
	game: true,
	args: { seat: { kind: 'seat' }, cause: { kind: 'text', optional: true } },
	run: (input, { seat, cause }) => {
		const at = gameOf(input);
		return deathReminder(at.game, seat as string, cause as DeathCause | undefined, at.characters);
	}
};
