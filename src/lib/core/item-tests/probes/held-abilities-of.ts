import { heldAbilitiesOf } from '#lib/core/rules/abilities/gained-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'heldAbilitiesOf',
	about: 'The abilities `seat` holds beyond its own: { characterId, via, works }.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return heldAbilitiesOf(at.game, seat as string, at.characters);
	}
};
