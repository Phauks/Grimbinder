import { abilityState } from '#lib/core/rules/abilities/ability.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'abilityState',
	about: "The seat's ability now: `works`, its `impairments` and why.",
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return abilityState(at.game, seat as string, at.characters);
	}
};
