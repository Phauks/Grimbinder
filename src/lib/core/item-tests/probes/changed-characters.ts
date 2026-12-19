import { changedCharacters } from '#lib/core/engine/index.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'changedCharacters',
	about: 'Each seat whose character changed since dawn: { seatId, from, characterId }.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return changedCharacters(at.session.log, at.game);
	}
};
