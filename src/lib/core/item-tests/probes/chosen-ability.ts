import { chosenAbility } from '#lib/core/rules/abilities/chosen-ability.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'chosenAbility',
	about: 'The ability `seat` chose as `via`: { characterId, fromSeat? }, or null.',
	game: true,
	args: { seat: { kind: 'seat' }, via: { kind: 'character' } },
	run: (input, { seat, via }) => {
		const at = gameOf(input);
		return chosenAbility(at.game, seat as string, via as string, at.characters);
	}
};
