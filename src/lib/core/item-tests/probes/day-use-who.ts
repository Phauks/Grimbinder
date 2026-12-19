import { dayUseWho } from '#lib/core/rules/day/day-claims.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayUseWho',
	about:
		'Whom `character`\'s day ability is used on, as its rules say ("nominee", "nominator", ...), or null.',
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return dayUseWho(at.game, character as string, at.characters);
	}
};
