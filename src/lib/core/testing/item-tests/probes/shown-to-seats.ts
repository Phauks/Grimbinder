import { shownToSeats } from '#lib/core/rules/night/shown-to.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'shownToSeats',
	about:
		"The seats shown `characterId`'s token by its `shownTo` rule now (those marked for it); null without such a rule.",
	game: true,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => {
		const at = gameOf(input);
		return shownToSeats(at.game, characterId as string, at.characters) ?? null;
	}
};
