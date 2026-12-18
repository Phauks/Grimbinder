import { gainedAbilities } from '#lib/core/rules/abilities/gained-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'gainedAbilities',
	about:
		'The abilities seats hold now beyond their own that work: { seatId, via, characterId, ... }; `wakes` also keeps those a drunk or poisoned holder still wakes for.',
	game: true,
	args: { wakes: { kind: 'boolean', optional: true } },
	run: (input, { wakes }) => {
		const at = gameOf(input);
		return gainedAbilities(at.game, at.characters, (wakes as boolean | undefined) ?? false);
	}
};
