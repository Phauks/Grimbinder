import { savantStatements } from '#lib/core/rules/savant/savant.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'savantStatements',
	about:
		'The statements the grimoire can work out for `seatId` today: { key, template, group, parts, truth, byDefault, dependsOn, why }.',
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return savantStatements(at.game, seatId as string, at.characters);
	}
};
