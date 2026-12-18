import { gainedAbilities } from '#lib/core/rules/abilities/gained-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'gainedAbilities',
	about:
		'Each ability a player gained from another character that they have now: { seatId, via, characterId, status }; `wakes` keeps only those that wake them.',
	game: true,
	args: { wakes: { kind: 'boolean', optional: true } },
	run: (input, { wakes }) => {
		const at = gameOf(input);
		return gainedAbilities(at.game, at.characters, (wakes as boolean | undefined) ?? false);
	}
};
