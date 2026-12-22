/**
 * What a player may not do today because of a reminder on them (the `keepsFrom` part: a player
 * Ultimate Werewolf's Enchantress silenced, or its Old Hag sent out of the village). Read by the
 * vote, the nominations, protection by day and the room's call.
 */
import type { KeptFrom } from '#lib/core/data/parts/keeps-from.ts';
import type { CharacterId } from '#lib/core/data/types.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import { getSeat } from '#lib/core/model/selectors.ts';
import type { Game, ReminderId, SeatId } from '#lib/core/model/types.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';

export interface KeptFromBy {
	characterId: CharacterId;
	reminderId: ReminderId;
}

/** The character and reminder keeping `seatId` from `what`, or undefined when nothing does. */
export function keptFrom(
	game: Game,
	seatId: SeatId,
	what: KeptFrom,
	characters: CharacterLookup
): KeptFromBy | undefined {
	const reminder = getSeat(game, seatId)?.reminders.find((r) => {
		const rule = rulesFor(game, r.characterId, characters)?.keepsFrom;
		return rule?.token === r.label && rule.from.includes(what);
	});
	return reminder && { characterId: reminder.characterId, reminderId: reminder.reminderId };
}

/** The living players who may not speak today, in seat order, for the room's call. */
export function keptFromSpeaking(game: Game, characters: CharacterLookup): SeatId[] {
	return game.seating.filter(
		(s) => !game.seats[s].dead && keptFrom(game, s, 'speaking', characters) !== undefined
	);
}
