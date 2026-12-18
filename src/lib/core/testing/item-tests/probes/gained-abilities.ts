import { gainedAbilities } from '#lib/core/rules/abilities/gained-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'gainedAbilities',
	about:
		"Each player's gained (or about to be gained) ability: { seatId, characterId, via, status }; `wakes` for the night steps.",
	game: true,
	args: { wakes: { kind: 'boolean', optional: true } },
	run: (input, { wakes }) => {
		const at = gameOf(input);
		return gainedAbilities(at.game, at.characters, (wakes as boolean | undefined) ?? false);
	}
};
