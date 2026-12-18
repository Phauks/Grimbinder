import { reliability } from '#lib/core/rules/night/info/reliability.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'reliability',
	about:
		"How far `seat`'s info as `character` can be trusted tonight: { mustBeFalse?, falseBy?, impairments, misregister, registrations, ... }.",
	game: true,
	args: { seat: { kind: 'seat' }, character: { kind: 'character' } },
	run: (input, { seat, character }) => {
		const at = gameOf(input);
		return reliability(at.game, seat as string, character as string, at.characters);
	}
};
