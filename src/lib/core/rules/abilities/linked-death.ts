/**
 * Players who die together (`linkedDeath` in a rules block): when a player carrying that
 * character's reminder dies, every other living player carrying it dies too. Cupid's Lovers in
 * Ultimate Werewolf (https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook). A
 * suggestion: the board offers the deaths, and the Storyteller may leave them. With `takes: 'self'`, the
 * reminder's character's own player dies instead, and takes nobody with them: the Dire Wolf when
 * their companion dies (https://board-games.fandom.com/wiki/Ultimate_Werewolf/Roles).
 */
import type { CharacterId, ReminderLabel } from '#lib/core/data/types.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import { trueCharacter } from '#lib/core/model/selectors.ts';
import type { Game, SeatId } from '#lib/core/model/types.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';

/** The players a death takes with it, and whose reminder links them. */
export interface LinkedDeaths {
	characterId: CharacterId;
	token: ReminderLabel;
	seatIds: SeatId[];
}

/** Who else dies with the player in `seatId`, who has just died; undefined when nobody. */
export function linkedDeaths(
	game: Game,
	seatId: SeatId,
	characters: CharacterLookup
): LinkedDeaths | undefined {
	const seat = game.seats[seatId];
	if (!seat?.dead) return undefined;
	for (const reminder of seat.reminders) {
		const link = rulesFor(game, reminder.characterId, characters)?.linkedDeath;
		const label = reminder.label.toLowerCase();
		if (!link || link.token.toLowerCase() !== label) continue;
		const seatIds = game.seating.filter(
			(id) =>
				id !== seatId &&
				!game.seats[id].dead &&
				(link.takes === 'self'
					? trueCharacter(game, id, characters) === reminder.characterId
					: game.seats[id].reminders.some(
							(r) => r.characterId === reminder.characterId && r.label.toLowerCase() === label
						))
		);
		if (seatIds.length > 0)
			return { characterId: reminder.characterId, token: link.token, seatIds };
	}
	return undefined;
}
