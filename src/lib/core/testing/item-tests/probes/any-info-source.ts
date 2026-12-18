import { anyInfoSource } from '#lib/core/rules/night/info/reliability.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'anyInfoSource',
	about:
		'The seat whose character lets the Storyteller give any information: { seatId, characterId }, or null.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return anyInfoSource(at.game, at.characters);
	}
};
