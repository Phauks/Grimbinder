import { nightOrder } from '#lib/core/rules/night/night-order.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightOrder',
	about:
		'The night order on the `night` for the characters cast, from the night sheet, with the official characters to place a homebrew one: { night, steps: [{ id, notes, ... }], omitted }.',
	game: true,
	args: { night: { kind: 'choice', of: ['first', 'other'] } },
	run: (input, { night }) => {
		const at = gameOf(input);
		return nightOrder({
			night: night as 'first' | 'other',
			sheet: input.data.nightSheet,
			official: input.data.byId,
			players: at.game.seating.length,
			inPlay: at.game.seating.flatMap((id) => {
				const character = at.characters.get(at.game.seats[id].characterId ?? '');
				return character ? [character] : [];
			})
		});
	}
};
