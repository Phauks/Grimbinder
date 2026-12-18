import { typeOf } from '#lib/core/model/selectors.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'typeOf',
	about: 'The character type of `seatId`\'s true character, such as "demon"; null when unset.',
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return typeOf(at.game, seatId as string, at.characters) ?? null;
	}
};
