import { nightKill } from '#lib/core/rules/night/night-kill.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightKill',
	about: 'The kill `seat` makes tonight as `character`, or null when it makes none.',
	game: true,
	args: { seat: { kind: 'seat' }, character: { kind: 'character' } },
	run: (input, { seat, character }) => {
		const at = gameOf(input);
		return nightKill(at.game, seat as string, character as string, at.characters);
	}
};
