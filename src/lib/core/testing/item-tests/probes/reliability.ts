import { reliability } from '#lib/core/rules/night/info/reliability.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'reliability',
	about:
		'How far the info `seatId` gets as `characterId` tonight can be trusted: { unreliable?, mustBeFalse?, misregister, registrations, impairments, ... }.',
	game: true,
	args: { seatId: { kind: 'seat' }, characterId: { kind: 'character' } },
	run: (input, { seatId, characterId }) => {
		const at = gameOf(input);
		return reliability(at.game, seatId as string, characterId as string, at.characters);
	}
};
