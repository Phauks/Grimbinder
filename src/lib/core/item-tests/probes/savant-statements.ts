import { savantStatements } from '#lib/core/rules/savant/savant.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'savantStatements',
	about:
		'The statements the grimoire can work out for `seat` today: { key, template, group, parts, truth, byDefault, dependsOn, why }.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return savantStatements(at.game, seat as string, at.characters);
	}
};
