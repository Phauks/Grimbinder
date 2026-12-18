import { isTraveller } from '#lib/core/model/selectors.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'isTraveller',
	about: 'Whether the character `seat` really is is a Traveller.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return isTraveller(at.game, seat as string, at.characters);
	}
};
