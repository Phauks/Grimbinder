/**
 * A night step shared by every player of its character's type (`typeNightStep`,
 * `data/parts/type-night-step.ts`): Ultimate Werewolf's Werewolves choose together, whichever
 * Werewolf roles were dealt (https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook).
 */
import type { CharacterId } from '#lib/core/data/types.ts';
import { scriptCharacterIds, type CharacterLookup } from '#lib/core/model/characters.ts';
import { trueCharacter } from '#lib/core/model/selectors.ts';
import type { Game, SeatId } from '#lib/core/model/types.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';
import { actsTonight } from './night-order.ts';
import { wakeConditionMet } from './wakes-when.ts';

/**
 * The players who share `characterId`'s step: those holding it, and those who truly are of its
 * type and whose own condition for waking holds (a Dream Wolf still asleep is left out).
 * Undefined for a character whose step is only its own.
 */
export function typeStepSeats(
	game: Game,
	characterId: CharacterId,
	characters: CharacterLookup
): SeatId[] | undefined {
	if (!rulesFor(game, characterId, characters)?.typeNightStep) return undefined;
	const type = characters.get(characterId)?.type;
	return game.seating.filter((s) => {
		if (game.seats[s].characterId === characterId) return true;
		const own = trueCharacter(game, s, characters);
		return (
			own !== undefined &&
			characters.get(own)?.type === type &&
			wakeConditionMet(game, own, s, characters, new Set())
		);
	});
}

/** Characters of the script nobody holds whose step still wakes players of their type. */
export function typeStepsInPlay(game: Game, characters: CharacterLookup): CharacterId[] {
	return scriptCharacterIds(game.script).filter((id) => {
		const seats = typeStepSeats(game, id, characters);
		return !!seats && seats.length > 0 && !seats.some((s) => game.seats[s].characterId === id);
	});
}

/** The characters whose shared step `seatId` wakes for. */
export function typeStepsOf(
	game: Game,
	seatId: SeatId,
	characters: CharacterLookup
): CharacterId[] {
	return scriptCharacterIds(game.script).filter((id) =>
		typeStepSeats(game, id, characters)?.includes(seatId)
	);
}

/**
 * Whether a player's character has a step on nights after the first, its own or one its type
 * shares, whether or not it wakes tonight.
 */
export function wakesOtherNights(game: Game, seatId: SeatId, characters: CharacterLookup): boolean {
	const own = trueCharacter(game, seatId, characters);
	return [...(own === undefined ? [] : [own]), ...typeStepsOf(game, seatId, characters)].some(
		(id) => {
			const character = characters.get(id);
			return !!character && actsTonight(character, 'other');
		}
	);
}
