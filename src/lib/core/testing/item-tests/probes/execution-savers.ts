import { executionSavers } from '#lib/core/rules/abilities/protection.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'executionSavers',
	about:
		'What may keep `seatId` alive when executed: { source, problem? }, problem saying why it would not hold now.',
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return executionSavers(at.game, seatId as string, at.characters);
	}
};
