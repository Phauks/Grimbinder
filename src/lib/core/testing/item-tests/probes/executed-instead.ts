import { executedInstead } from '#lib/core/rules/day/executed-instead.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'executedInstead',
	about:
		'Who may be executed instead of `seat` (the Scapegoat): { seatId, characterId } each; [] when no one.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return executedInstead(at.game, seat as string, at.characters);
	}
};
