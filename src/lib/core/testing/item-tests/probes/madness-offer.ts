import { madnessOffer } from '#lib/core/rules/day/madness.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'madnessOffer',
	about:
		'What the app offers by day when `seat`, made mad by `character`, breaks their madness: { characterId, seatId, breaking, dies? }; null when none.',
	game: true,
	args: { character: { kind: 'character' }, seat: { kind: 'seat' } },
	run: (input, { character, seat }) => {
		const at = gameOf(input);
		return madnessOffer(at.game, character as string, seat as string, at.characters);
	}
};
