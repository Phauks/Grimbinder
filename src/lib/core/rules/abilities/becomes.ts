/**
 * Reminders that say a player changed character or alignment (Trevor, 2026-10-19: "populate
 * a choice to change them into the demon"): the character's `becomes` rule
 * (`data/parts/becomes.ts`). Placing or taking off such a reminder offers the change; the
 * Storyteller confirms it or leaves the player as they are.
 */
import { isDemonType } from '#lib/core/rules/demon-type.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';
import { abilityState } from './ability.ts';
import { baseCounts } from '#lib/core/rules/setup/distribution.ts';
import type { Alignment, CharacterId } from '#lib/core/data/types.ts';
import { scriptCharacterIds, type CharacterLookup } from '#lib/core/model/characters.ts';
import { abilityHolders } from './gained-abilities.ts';
import { earlierTokens, jinxedPartners } from '#lib/core/rules/jinxes/jinxes.ts';
import {
	aliveNeighbours,
	alignmentOf,
	registersAsDead,
	replacedBy,
	trueCharacter,
	typeOf
} from '#lib/core/model/selectors.ts';
import type { Game, Reminder, SeatId } from '#lib/core/model/types.ts';
import { registrations } from './registration.ts';

/**
 * Why `seatId` can't turn good by an ability, by a jinx on the script that says `noTurnGood`:
 * the ability they hold from a giver (the Boffin's Demon with the Goon ability,
 * https://wiki.bloodontheclocktower.com/Boffin#Related_Jinxes), or their own character, which
 * a changer gave them while they were evil (an evil player the Pit-Hag turns into the Cult
 * Leader, https://wiki.bloodontheclocktower.com/Pit-Hag#Related_Jinxes). `characterId` is
 * the ability that can't turn them good, `via` the jinxed giver or changer. Undefined when
 * nothing stops them.
 */
export function cantTurnGood(
	game: Game,
	seatId: SeatId,
	characters: CharacterLookup
): { characterId: CharacterId; via: CharacterId } | undefined {
	const seat = game.seats[seatId];
	if (!seat) return undefined;
	const jinxed = (via: CharacterId, id: CharacterId) =>
		jinxedPartners(via, 'noTurnGood', game.script, characters).includes(id);
	for (const held of seat.abilities ?? []) {
		if (held.via !== undefined && jinxed(held.via, held.characterId))
			return { characterId: held.characterId, via: held.via };
	}
	const own = trueCharacter(game, seatId, characters);
	const by = seat.changedBy;
	if (own !== undefined && by?.alignment === 'evil' && jinxed(by.via, own))
		return { characterId: own, via: by.via };
	return undefined;
}

/**
 * The good players who neighbour a Demon: each Demon's nearest living good player each way,
 * skipping dead and evil players, as the Marionette's own neighbour is counted
 * (https://wiki.bloodontheclocktower.com/Marionette). For a jinx that makes one of them a
 * character (`givenInstead` `becomes` with `where: "demon-good-neighbour"`, the Plague Doctor's Marionette).
 */
export function demonGoodNeighbours(game: Game, characters: CharacterLookup): SeatId[] {
	const demons = game.seating.filter((id) => isDemonType(game, typeOf(game, id, characters)));
	const skip = (id: SeatId) =>
		registersAsDead(game, id, characters) || alignmentOf(game, id) !== 'good';
	return [...new Set(demons.flatMap((id) => aliveNeighbours(game, id, characters, skip)))];
}

/**
 * The reminder of `characterId` that says its carrier truly is that character, under the
 * token they were shown (`replacedBy`: the Marionette's Is The Marionette), so a player can
 * become it without being told. Undefined for a character with none.
 */
export function replacingReminder(
	characterId: CharacterId,
	characters: CharacterLookup
): Reminder | undefined {
	const character = characters.get(characterId);
	if (!character) return undefined;
	return [...character.reminders, ...character.remindersGlobal]
		.map((label) => ({ characterId, label }))
		.find((reminder) => replacedBy(reminder, characters)?.id === characterId);
}

/**
 * The change to offer:
 * - `demon`: `seatId` becomes `characterId`, the Demon taken over, as evil;
 * - `evil`: `seatId`, playing `characterId`, turns evil;
 * - `swap`: `seatId`, a Demon, and `withSeatId` swap characters and alignments;
 * - `alignment`: `seatId`, playing `characterId`, takes `alignment` (the carrier's);
 * - `character`: `seatId` becomes `characterId`, the character of a player who died, with that
 *   player's `alignment` (`inheritedCharacterOffer`).
 */
export type BecomesOffer =
	| { into: 'demon' | 'evil'; seatId: SeatId; characterId: CharacterId }
	| {
			into: 'alignment' | 'character';
			seatId: SeatId;
			characterId: CharacterId;
			alignment: Alignment;
	  }
	| { into: 'swap'; seatId: SeatId; withSeatId: SeatId };

/**
 * What `reminder`, just placed on `seatId` (or just taken off it, with `when: 'removed'`),
 * offers; none when its character's rule doesn't say so or the change has nothing to do.
 */
export function becomesOffer(
	game: Game,
	seatId: SeatId,
	reminder: Pick<Reminder, 'characterId' | 'label'>,
	characters: CharacterLookup,
	when: 'placed' | 'removed' = 'placed'
): BecomesOffer | undefined {
	const rule = rulesFor(game, reminder.characterId, characters)?.becomes;
	if (rule?.token !== reminder.label || (rule.when ?? 'placed') !== when) return undefined;
	if (rule.into === 'carrier-character' || !game.seats[seatId]) return undefined;
	// Its player's ability must work, unless the rule says even if drunk or poisoned: anyone
	// with its ability, gained or held too.
	const owners = abilityHolders(game, reminder.characterId, characters);
	if (
		!rule.evenIfImpaired &&
		owners.length > 0 &&
		!owners.some((id) => abilityState(game, id, characters).works)
	)
		return undefined;
	// Not once its own token says the ability was used (a Mezepheles marked No Ability).
	const { spent } = rule;
	if (
		spent !== undefined &&
		owners.length > 0 &&
		owners.every((id) =>
			game.seats[id].reminders.some(
				(r) => r.characterId === reminder.characterId && r.label === spent
			)
		)
	)
		return undefined;
	const isDemon = isDemonType(game, typeOf(game, seatId, characters));

	if (rule.into === 'evil') {
		const characterId = trueCharacter(game, seatId, characters);
		if (characterId === undefined || alignmentOf(game, seatId) === 'evil') return undefined;
		return { into: 'evil', seatId, characterId };
	}
	if (rule.into === 'carrier-alignment') {
		// The token's character's own player takes the carrier's alignment: the one the carrier
		// registers as to that character, which may differ from their true one (the Recluse
		// might register as evil to the Ogre, the Spy always registers as evil to it:
		// https://wiki.bloodontheclocktower.com/Ogre#Related_Jinxes). The first that would
		// change the owner is offered; the Storyteller confirms it or leaves them as they are.
		const truly = alignmentOf(game, seatId);
		const owner = owners.find((id) => id !== seatId);
		if (owner === undefined || truly === undefined) return undefined;
		const registered = registrations(game, characters, reminder.characterId).find(
			(r) => r.seatId === seatId
		);
		// A jinx may keep the owner from turning good by this ability.
		const blocked = (a: Alignment) => a === 'good' && cantTurnGood(game, owner, characters);
		const alignment = (registered?.alignments ?? [truly]).find(
			(a) => a !== alignmentOf(game, owner) && !blocked(a)
		);
		if (alignment === undefined) return undefined;
		return { into: 'alignment', seatId: owner, characterId: reminder.characterId, alignment };
	}
	if (rule.into === 'swap') {
		// The Demon the token's character chose swaps with that character's player.
		const withSeatId = swapPartner(game, reminder.characterId, characters, seatId);
		return isDemon && withSeatId !== undefined ? { into: 'swap', seatId, withSeatId } : undefined;
	}
	// The character the token is named after, when that is one of the Demon type on the script
	// (Ultimate Werewolf's Werewolf token), else the dead Demon's (the one taken over), else
	// another Demon in play.
	if (isDemon) return undefined;
	const named = scriptCharacterIds(game.script).find((id) => {
		const c = characters.get(id);
		return c?.name === reminder.label && isDemonType(game, c.type);
	});
	if (named !== undefined) return { into: 'demon', seatId, characterId: named };
	const demons = game.seating.filter(
		(id) => id !== seatId && isDemonType(game, typeOf(game, id, characters))
	);
	const taken = demons.find((id) => game.seats[id].dead) ?? demons[0];
	const characterId = taken === undefined ? undefined : trueCharacter(game, taken, characters);
	return characterId === undefined ? undefined : { into: 'demon', seatId, characterId };
}

/**
 * The change `seatId`'s death offers: a living player whose character takes over the character
 * of the player its token marks (`becomes.into` `carrier-character`, Ultimate Werewolf's
 * Doppelganger) becomes the dead player's character, on their team. None when nobody marked
 * them, or that player's ability doesn't work.
 */
export function inheritedCharacterOffer(
	game: Game,
	seatId: SeatId,
	characters: CharacterLookup
): Extract<BecomesOffer, { into: 'alignment' | 'character' }> | undefined {
	const seat = game.seats[seatId];
	const characterId = trueCharacter(game, seatId, characters);
	const alignment = alignmentOf(game, seatId);
	if (!seat?.dead || characterId === undefined || alignment === undefined) return undefined;
	for (const r of seat.reminders) {
		const rule = rulesFor(game, r.characterId, characters)?.becomes;
		if (rule?.into !== 'carrier-character' || rule.token !== r.label) continue;
		const heir = abilityHolders(game, r.characterId, characters).find(
			(id) =>
				id !== seatId &&
				!game.seats[id].dead &&
				(rule.evenIfImpaired || abilityState(game, id, characters).works)
		);
		if (heir !== undefined) return { into: 'character', seatId: heir, characterId, alignment };
	}
	return undefined;
}

/**
 * The player who swaps when `characterId`'s ability picks the Demon (`becomes.into: 'swap'`):
 * its own player, else a player who gained or holds its ability (`abilityHolders`: the
 * Philosopher who chose the Snake Charmer, https://wiki.bloodontheclocktower.com/Snake_Charmer).
 * A Drunk who only thinks they are it has no ability, so is never one.
 */
export function swapPartner(
	game: Game,
	characterId: CharacterId,
	characters: CharacterLookup,
	except?: SeatId
): SeatId | undefined {
	const holders = abilityHolders(game, characterId, characters).filter((id) => id !== except);
	return holders.find((id) => trueCharacter(game, id, characters) === characterId) ?? holders[0];
}

/**
 * What `chooser`, with `characterId`'s swap ability (`becomes.into: 'swap'`), choosing
 * `chosen` tonight does: with the Demon, the two swap characters and alignments and its
 * `token` goes on the old Demon, now `characterId`; with anyone else, nothing (undefined).
 */
export function swapChoice(
	game: Game,
	characterId: CharacterId,
	chosen: SeatId,
	characters: CharacterLookup
): { seatId: SeatId; withSeatId: SeatId; mark: Reminder } | undefined {
	const rule = rulesFor(game, characterId, characters)?.becomes;
	if (rule?.into !== 'swap') return undefined;
	if (!isDemonType(game, typeOf(game, chosen, characters))) return undefined;
	const withSeatId = swapPartner(game, characterId, characters, chosen);
	if (withSeatId === undefined) return undefined;
	return { seatId: chosen, withSeatId, mark: { characterId, label: rule.token } };
}

/**
 * The alignment change `seatId`'s new alignment offers: a player whose character follows the
 * alignment of the player its token marks (`becomes.follows`, the Ogre's optional rule,
 * https://wiki.bloodontheclocktower.com/Ogre) takes it too. None when no such token is on
 * `seatId` or its player already has that alignment.
 */
export function followedAlignmentOffer(
	game: Game,
	seatId: SeatId,
	characters: CharacterLookup
): BecomesOffer | undefined {
	for (const reminder of game.seats[seatId]?.reminders ?? []) {
		if (!rulesFor(game, reminder.characterId, characters)?.becomes?.follows) continue;
		const offer = becomesOffer(game, seatId, reminder, characters);
		if (offer) return offer;
	}
	return undefined;
}

/**
 * The player whose `characterId` changes a chosen player's character tonight
 * (`changesCharacter`): a living player with its ability (`abilityHolders`: its own, or one who
 * gained or holds it, the Alchemist-Summoner or the Demon with the Boffin's Huntsman; or dead,
 * when it acts when dead; only once
 * dead, when its ability is set off by its player's death, `onDeath`: the Hatter's tea party),
 * with its `token` on them when the rule names one (the Summoner's Night 3) and without its
 * `spent` token (the Huntsman's No Ability), and someone to change when only some characters
 * change (the Huntsman's Damsel, the Hatter's Minions and Demon). A jinx's `changesCharacter` `token` counts
 * as its `token` for that partner alone (the Summoner's Pukka on Night 2, `earlyOnly`).
 */
export function characterChanger(
	game: Game,
	characterId: CharacterId,
	characters: CharacterLookup
): SeatId | undefined {
	const rules = rulesFor(game, characterId, characters);
	const rule = rules?.changesCharacter;
	if (!rule) return undefined;
	const carries = (id: SeatId, label: string) =>
		game.seats[id].reminders.some((r) => r.characterId === characterId && r.label === label);
	if (rule.firstNight && game.pastDays.length > 0) return undefined;
	if (rule.upTo === 'minions' && minionsLeft(game, characters, rule.extraMinions) <= 0)
		return undefined;
	if (rule.minMinions !== undefined && usualMinions(game, characters) < rule.minMinions)
		return undefined;
	// A jinx may let it create a partner early, on another token (the Summoner's Pukka).
	const early = rule.token === undefined ? [] : earlierTokens(game, characterId, characters);
	const changer = abilityHolders(game, characterId, characters).find(
		(id) =>
			(!game.seats[id].dead || rules?.actsWhenDead === true) &&
			(!rule.afterDeath || game.seats[id].dead === true) &&
			(rule.token === undefined ||
				carries(id, rule.token) ||
				early.some((e) => carries(id, e.token))) &&
			(rule.spent === undefined || !carries(id, rule.spent))
	);
	if (changer === undefined) return undefined;
	return changeableSeats(game, characterId, characters).length > 0 ? changer : undefined;
}

/**
 * The only characters `characterId`'s `changesCharacter` may make tonight, when its player
 * carries a jinx's `changesCharacter` `token` but not the rule's own (the Summoner may summon a
 * Pukka on the 2nd night instead of the 3rd,
 * https://wiki.bloodontheclocktower.com/Summoner#Related_Jinxes). Undefined when the usual
 * choice holds.
 */
export function earlyOnly(
	game: Game,
	characterId: CharacterId,
	characters: CharacterLookup
): CharacterId[] | undefined {
	const token = rulesFor(game, characterId, characters)?.changesCharacter?.token;
	if (token === undefined) return undefined;
	const changer = characterChanger(game, characterId, characters);
	if (changer === undefined) return undefined;
	const carries = (label: string) =>
		game.seats[changer].reminders.some((r) => r.characterId === characterId && r.label === label);
	if (carries(token)) return undefined;
	return earlierTokens(game, characterId, characters)
		.filter((e) => carries(e.token))
		.map((e) => e.partner);
}

/**
 * How many more Minions the player count usually has, plus `extra` (the Lord of Typhon's),
 * than are in play (`upTo: 'minions'`, the Kazali's): Travellers are not counted.
 */
/** How many Minions the player count usually has: Travellers are not counted. */
function usualMinions(game: Game, characters: CharacterLookup): number {
	const dealt = game.seating.filter((id) => typeOf(game, id, characters) !== 'traveller');
	return baseCounts(dealt.length).minion;
}

export function minionsLeft(game: Game, characters: CharacterLookup, extra = 0): number {
	const dealt = game.seating.filter((id) => typeOf(game, id, characters) !== 'traveller');
	const minions = dealt.filter((id) => typeOf(game, id, characters) === 'minion').length;
	return baseCounts(dealt.length).minion + extra - minions;
}

/**
 * The players `characterId`'s `changesCharacter` may change: all, its `onlyFrom` ones, or
 * with `sameType` the players of its `types` (the Hatter's Minions and Demon); never one its
 * `notMarked` token is on (the Cacklejack's Not Me), nor a Traveller with `notTravellers`.
 */
export function changeableSeats(
	game: Game,
	characterId: CharacterId,
	characters: CharacterLookup
): SeatId[] {
	const rule = rulesFor(game, characterId, characters)?.changesCharacter;
	const nearest = rule?.outward
		? outwardSeats(game, characterId, rule.types, characters)
		: undefined;
	const holders = rule?.upTo ? abilityHolders(game, characterId, characters) : [];
	return game.seating.filter((id) => {
		if (nearest && !nearest.includes(id)) return false;
		const own = trueCharacter(game, id, characters);
		if (rule?.notTravellers && typeOf(game, id, characters) === 'traveller') return false;
		if (rule?.upTo) {
			// Never its own player, one already of `types`, nor the Demon (the Marionette's
			// extra Minion comes from a good player).
			const type = typeOf(game, id, characters);
			if (
				holders.includes(id) ||
				isDemonType(game, type) ||
				(type && (rule.types as readonly string[]).includes(type))
			)
				return false;
		}
		if (rule?.onlyFrom && (own === undefined || !rule.onlyFrom.includes(own))) return false;
		if (
			rule?.notMarked &&
			game.seats[id].reminders.some(
				(r) => r.characterId === characterId && r.label === rule.notMarked
			)
		)
			return false;
		if (!rule?.sameType) return true;
		const type = typeOf(game, id, characters);
		return type !== undefined && (rule.types as readonly string[]).includes(type);
	});
}

/**
 * Walking out from `characterId`'s player both ways round the table, the first player on each
 * side who is not yet of `types` (`outward`: the Lord of Typhon's line of Minions).
 */
function outwardSeats(
	game: Game,
	characterId: CharacterId,
	types: readonly string[],
	characters: CharacterLookup
): SeatId[] {
	const seating = game.seating;
	const n = seating.length;
	const from = abilityHolders(game, characterId, characters)[0];
	const at = from === undefined ? -1 : seating.indexOf(from);
	if (at < 0) return [];
	const out: SeatId[] = [];
	for (const step of [-1, 1]) {
		for (let i = 1; i < n; i++) {
			const id = seating[(((at + step * i) % n) + n) % n];
			const type = typeOf(game, id, characters);
			if (type && types.includes(type)) continue;
			if (!out.includes(id)) out.push(id);
			break;
		}
	}
	return out;
}

/**
 * The players `characterId`'s `swapsCharacters` may choose to swap: those with a character,
 * except its `notTypes` (the Barber's "not another Demon"). A player of its `chooser` type is
 * still offered, as the one choosing may pick themself (the Demon), unless `first`, the player
 * already picked, is of that type too: then they are "another" one.
 */
export function swappableSeats(
	game: Game,
	characterId: CharacterId,
	characters: CharacterLookup,
	first?: SeatId
): SeatId[] {
	const rule = rulesFor(game, characterId, characters)?.swapsCharacters;
	if (!rule) return [];
	const barred = (rule.notTypes ?? []) as readonly string[];
	const firstIsChooser = first !== undefined && typeOf(game, first, characters) === rule.chooser;
	return game.seating.filter((id) => {
		const type = typeOf(game, id, characters);
		if (type === undefined || id === first) return false;
		if (!barred.includes(type)) return true;
		return type === rule.chooser && !firstIsChooser;
	});
}

/**
 * The alignments `characterId`'s player may take tonight (`takesNeighbourAlignment`: the Cult
 * Leader, https://wiki.bloodontheclocktower.com/Cult_Leader): its living player, and the
 * alignments of their living neighbours, one when both agree, both when they differ (the
 * Storyteller picks). None without such a player or a neighbour with an alignment.
 */
export function neighbourAlignments(
	game: Game,
	characterId: CharacterId,
	characters: CharacterLookup
): { seatId: SeatId; alignments: Alignment[] } | undefined {
	if (!rulesFor(game, characterId, characters)?.takesNeighbourAlignment) return undefined;
	const seatId = abilityHolders(game, characterId, characters).find((id) => !game.seats[id].dead);
	if (seatId === undefined) return undefined;
	// A jinx may keep them from turning good by this ability (`cantTurnGood`).
	const noGood = cantTurnGood(game, seatId, characters) !== undefined;
	const alignments = [
		...new Set(
			aliveNeighbours(game, seatId, characters).flatMap((id) => alignmentOf(game, id) ?? [])
		)
	]
		.filter((a) => !noGood || a !== 'good')
		.sort();
	return alignments.length ? { seatId, alignments } : undefined;
}

/**
 * The players who may become `characterId` when its player dies (`passesOn`: the Farmer's
 * alive good player, https://wiki.bloodontheclocktower.com/Farmer): alive ones when the rule
 * says so, of its alignment when it names one, and never a player who already is that
 * character. Empty for a character without the rule. The Storyteller picks among them.
 */
export function passOnSeats(
	game: Game,
	characterId: CharacterId,
	characters: CharacterLookup
): SeatId[] {
	const rule = rulesFor(game, characterId, characters)?.passesOn;
	if (!rule) return [];
	return game.seating.filter(
		(id) =>
			trueCharacter(game, id, characters) !== characterId &&
			(!rule.alive || !game.seats[id].dead) &&
			(!rule.alignment || alignmentOf(game, id) === rule.alignment)
	);
}
