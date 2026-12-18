import { survivesFirstDeath } from '#lib/core/rules/abilities/first-death.ts';
import type { DeathCause } from '#lib/core/model/types.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'survivesFirstDeath',
	about:
		'What lets `seat` survive its first death by `cause` ("execution", "demon", ...) now, or null when nothing does.',
	game: true,
	args: { seat: { kind: 'seat' }, cause: { kind: 'text', optional: true } },
	run: (input, { seat, cause }) => {
		const at = gameOf(input);
		return survivesFirstDeath(
			at.game,
			seat as string,
			cause as DeathCause | undefined,
			at.characters
		);
	}
};
