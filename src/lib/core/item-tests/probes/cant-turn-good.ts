import { cantTurnGood } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'cantTurnGood',
	about:
		'What jinx keeps `seat` from turning good by an ability it holds: { characterId, via }, or null.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return cantTurnGood(at.game, seat as string, at.characters);
	}
};
