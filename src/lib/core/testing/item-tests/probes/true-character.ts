import { trueCharacter } from '#lib/core/model/selectors.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'trueCharacter',
	about:
		'The character `seat` truly is (a Drunk or a Marionette, not the token they think), or null.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return trueCharacter(at.game, seat as string, at.characters);
	}
};
