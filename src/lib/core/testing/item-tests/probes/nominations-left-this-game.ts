import { nominationsLeftThisGame } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nominationsLeftThisGame',
	about:
		"How many nominations `seat` has left this game by its character's limit: { characterId, left }; null when it has no limit. `ignore` leaves one nomination entry out by its id.",
	game: true,
	args: { seat: { kind: 'seat' }, ignore: { kind: 'text', optional: true } },
	run: (input, { seat, ignore }) => {
		const at = gameOf(input);
		return nominationsLeftThisGame(
			at.game,
			seat as string,
			at.characters,
			ignore as string | undefined
		);
	}
};
