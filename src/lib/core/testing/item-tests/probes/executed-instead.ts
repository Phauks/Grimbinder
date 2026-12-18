import { executedInstead } from '#lib/core/rules/day/executed-instead.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'executedInstead',
	about:
		'Who may be executed instead of `seatId` (the Scapegoat): { seatId, characterId } each; [] when no one.',
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return executedInstead(at.game, seatId as string, at.characters);
	}
};
