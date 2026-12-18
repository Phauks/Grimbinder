import { nightKill } from '#lib/core/rules/night/night-kill.ts';
import { gameOf, type Probe } from './probe.ts';

/**
 * Each seat in order: how many players its character's step may kill tonight, or null where
 * its character doesn't kill (a Werewolf with Two Kills on them, after the Wolf Cub dies, 2).
 */
export const probe: Probe = {
	id: 'night.killMax',
	about:
		"Each seat in order: how many players its step may kill tonight, or null if it doesn't kill.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return at.game.seating.map((seatId) => {
			const characterId = at.game.seats[seatId]?.characterId;
			return (characterId && nightKill(at.game, seatId, characterId, at.characters)?.max) ?? null;
		});
	}
};
