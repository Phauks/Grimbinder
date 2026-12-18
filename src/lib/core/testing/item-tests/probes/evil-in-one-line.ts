import { evilInOneLine } from '#lib/core/rules/night/night-alerts.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'evilInOneLine',
	about:
		'Whether the evil players sit in one line with `seat` inside it, a neighbour on each side.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return evilInOneLine(at.game, seat as string, at.characters);
	}
};
