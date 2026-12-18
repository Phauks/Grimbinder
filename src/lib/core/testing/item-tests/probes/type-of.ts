import { typeOf } from '#lib/core/model/selectors.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'typeOf',
	about: 'The character type of the seat\'s true character, such as "outsider"; null when none.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return typeOf(at.game, seat as string, at.characters);
	}
};
