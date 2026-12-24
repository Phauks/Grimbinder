/**
 * The character night information comes from, for its player to see on the card (Trevor,
 * 2026-12-23: "show associated role that caused it if the user should know it? Ie) chef getting
 * 2 would see chef. But amnesiac and cannibal would not see that").
 *
 * It names only what the player already knows, and says nothing when in doubt:
 * - the character they were shown as their own (`seatRoles`), so a Drunk, a Marionette or a
 *   Lunatic sees the one they believe they are, never the real one;
 * - for an ability gained or held from another character, that character, and only when the rules
 *   say the player knows which it is (`gainedFrom.known`, `givesAbility.known`: the Philosopher
 *   chose it, https://wiki.bloodontheclocktower.com/Philosopher). A character that gives its
 *   player an ability without that mark names nothing at all, its own step included (the
 *   Amnesiac, https://wiki.bloodontheclocktower.com/Amnesiac).
 *
 * Information another player's character causes (a swap, a twin, "this character is in play")
 * has no source here: naming it would say what is in play.
 */
import type { CharacterId } from '#lib/core/data/index.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import { townSeesLate } from '#lib/core/model/late-players.ts';
import { trueCharacter } from '#lib/core/model/selectors.ts';
import type { Game, SeatId } from '#lib/core/model/types.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';
import type { NightStep } from '#lib/core/rules/night/night-order.ts';
import { seatRoles } from './seat-roles.ts';

/** The character `seatId`'s player knows as their own: a Traveller's is known to everyone. */
function knownAsOwn(
	game: Game,
	seatId: SeatId,
	characters: CharacterLookup
): CharacterId | undefined {
	const shown = seatRoles(game, characters)[seatId]?.characterId;
	if (shown) return shown;
	const id = game.seats[seatId]?.characterId;
	return id && townSeesLate(game, game.seats[seatId], characters.get(id)?.type) ? id : undefined;
}

export function infoSource(
	game: Game,
	step: NightStep,
	seatId: SeatId,
	characters: CharacterLookup
): CharacterId | undefined {
	const id = step.character?.id;
	const own = knownAsOwn(game, seatId, characters);
	// A step that tells a player their new character or alignment has no source to add.
	if (!id || !own || step.changed || step.setupAlignments || step.storytellerAbility)
		return undefined;

	const mine = rulesFor(game, own, characters);
	const givesMe =
		mine?.gainedFrom ?? (mine?.givesAbility?.to === 'self' ? mine.givesAbility : undefined);
	if (step.gained?.seatId === seatId) {
		const { via } = step.gained;
		if (via === own) return givesMe?.known ? id : undefined;
		// Given by another player's character (the Boffin's to the Demon).
		const given = via && rulesFor(game, via, characters)?.givesAbility;
		return given && given.to !== 'self' && given.known ? id : undefined;
	}
	if (givesMe && !givesMe.known) return undefined;
	// Their own step, by the name they know: a Lunatic's says the Demon they think they are.
	return id === own || id === trueCharacter(game, seatId, characters) ? own : undefined;
}
