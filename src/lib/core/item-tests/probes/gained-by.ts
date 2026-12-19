import type { GainedFrom } from '#lib/core/data/parts/gained-from.ts';
import { gainedBy } from '#lib/core/rules/abilities/gained-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'gainedBy',
	about:
		"The ability `seat` gained as `via` by the rules block's `rule` (its `gainedFrom`): { characterId, status?, fromSeat? }, or null.",
	game: true,
	args: { seat: { kind: 'seat' }, via: { kind: 'character' }, rule: { kind: 'any' } },
	run: (input, { seat, via, rule }) => {
		const at = gameOf(input);
		return gainedBy(at.game, seat as string, via as string, rule as GainedFrom, at.characters);
	}
};
