import { trueCharacter } from '#lib/core/model/selectors.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'trueCharacter',
	about: "`seatId`'s true character, whatever token they were shown; null when unset.",
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return trueCharacter(at.game, seatId as string, at.characters);
	}
};
