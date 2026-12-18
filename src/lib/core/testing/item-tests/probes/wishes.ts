import { wishes } from '#lib/core/rules/abilities/wishes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'wishes',
	about:
		"The game's wishes, oldest first: { entryId, seatId, characterId, text, granted, price?, clue?, effect? }.",
	game: true,
	args: {},
	run: (input) => wishes(gameOf(input).game)
};
