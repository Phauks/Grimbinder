/**
 * Valid targets for reminder tokens (Trevor, 2026-10-16): which seats a token may go on,
 * so the board can show fitting and unfitting players while the Storyteller places or
 * drags one. Each character's rules block says where its tokens go (`reminderTargets`, see
 * `data/parts/reminder-targets.ts`): our `data/rules/<id>.json`, or a custom character's `rules`.
 *
 * This only suggests and warns: a token on an unfitting seat is never refused (the
 * Storyteller can override anything). Checks use the true character and the alignment the
 * rules use (`trueCharacter`, `alignmentOf`). A character type or good/evil check also fits
 * what a player may register as: the Recluse may let an ability that affects only Minions
 * work on them, the Spy one that affects only good players (Trevor, 2026-10-27: the Preacher
 * may choose a Recluse; https://wiki.bloodontheclocktower.com/Recluse,
 * https://wiki.bloodontheclocktower.com/Spy). So does a neighbour of a seat that may register
 * as the Demon (the Marionette beside a Recluse; Trevor, 2026-10-23).
 */
import type {
	DiffersFrom,
	NeighbourRule,
	TargetRule
} from '#lib/core/data/parts/reminder-targets.ts';
import { isGoodOrEvil, type CharacterId, type ReminderLabel } from '#lib/core/data/types.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import {
	aliveNeighbours,
	alignmentOf,
	registersAsDead,
	trueCharacter,
	typeOf
} from '#lib/core/model/selectors.ts';
import type { Game, Reminder, ReminderInstance, SeatId } from '#lib/core/model/types.ts';
import type { PastPicks, Pick } from '#lib/core/model/picks.ts';
import { chosenToken } from '#lib/core/rules/abilities/chosen-count.ts';
import { abilityState } from '#lib/core/rules/abilities/ability.ts';
import { registrations } from '#lib/core/rules/abilities/registration.ts';
import { heldAbilitiesOf } from '#lib/core/rules/abilities/gained-abilities.ts';
import { carrierJinx } from '#lib/core/rules/jinxes/jinxes.ts';
import { secondDemonPartner } from '#lib/core/rules/jinxes/jinx-effects.ts';
import { choiceJinx } from '#lib/core/rules/jinxes/jinx-targets.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';

export interface CharacterTargets {
	labels: Readonly<Record<ReminderLabel, TargetRule>>;
}

/**
 * Why a seat doesn't fit a token's rule, one code per broken condition:
 * - `global`: the token marks the game, not a player;
 * - `not-self` / `self`: only the owner's seat, or never the owner's seat;
 * - `type`, `alignment`, `character`, `life`: the seat's true character type (or the type
 *   of the token it was dealt, for `shown`), alignment, character, or alive/dead state is
 *   wrong;
 * - `neighbour`: not a neighbour as the rule counts them;
 * - `with-label` / `not-with-label`: missing, or already carrying, the owner's other token;
 * - `max-placed`: as many copies of the token as may be out at once are on other players;
 * - `last-night` / `previous-pick` / `earlier-pick`: the pick must differ (`differsFrom`) from
 *   last night's, the previous one or every earlier one, and this player was picked then
 *   (or, for `type`, has the character type that pick's player had then);
 * - `jinx`: a jinx on the script says who carries this `carrierIsDemon` token, and it is not
 *   this player (`carrierJinx`: a Minion while the Magician lives, the Scarlet Woman once she
 *   babysits Lil' Monsta), or that this `becomes` token makes no second Demon while another
 *   living player is the partner (`secondDemonPartner`: the Scarlet Woman with a living Fang
 *   Gu or Al-Hadikhia);
 * - `jinx-choice` / `jinx-redirect`: a jinx says the token's character can't choose this
 *   player (`cannotChoose`), or that the Storyteller chooses another player instead
 *   (`storytellerChooses` `another-player`), as its tokens mark its choices (`choiceJinx`,
 *   M44). Judged for any token, with or without a target rule (a custom character's).
 */
export type TargetMiss =
	| 'global'
	| 'not-self'
	| 'self'
	| 'type'
	| 'alignment'
	| 'character'
	| 'life'
	| 'neighbour'
	| 'with-label'
	| 'not-with-label'
	| 'max-placed'
	| 'last-night'
	| 'previous-pick'
	| 'earlier-pick'
	| 'jinx'
	| 'jinx-choice'
	| 'jinx-redirect';

export interface TargetFit {
	seatId: SeatId;
	/** Empty when the seat fits. */
	misses: TargetMiss[];
}

/**
 * The rule for a token, or undefined for a token whose character's rules give none. The token
 * marking whom a character chose (`chooses`) goes where the choice says unless it has a rule.
 */
export function targetRule(
	game: Game,
	reminder: Reminder,
	characters: CharacterLookup
): TargetRule | undefined {
	const rules = rulesFor(game, reminder.characterId, characters);
	const own = rules?.reminderTargets?.[reminder.label];
	const character = characters.get(reminder.characterId);
	if (own || !rules?.chooses || !character) return own;
	if (chosenToken(character, rules) !== reminder.label) return undefined;
	const { who, notSelf } = rules.chooses;
	return { ...(who !== 'players' && { life: who }), ...(notSelf && { seat: 'other' }) };
}

/**
 * Whether the token exists in this game: one with `minOwners` only while that many seats hold
 * its character (the Village Idiot's Drunk, with 2 or more Village Idiots; Trevor,
 * 2026-10-23), and never a stand-in for a given ability's tokens (`givesAbility.standIns`,
 * the Hermit's 1, 2 and 3: each holder has its own copies of the real ones, M68).
 */
export function reminderOffered(
	game: Game,
	reminder: Reminder,
	characters: CharacterLookup
): boolean {
	const gives = rulesFor(game, reminder.characterId, characters)?.givesAbility;
	if (gives?.standIns?.includes(reminder.label)) return false;
	const min = targetRule(game, reminder, characters)?.minOwners;
	return min === undefined || ownerSeats(game, reminder.characterId, characters).length >= min;
}

/** Seats whose true character (or character token) is the token's character. */
export function ownerSeats(
	game: Game,
	characterId: CharacterId,
	characters: CharacterLookup
): SeatId[] {
	return game.seating.filter(
		(id) =>
			game.seats[id].characterId === characterId ||
			trueCharacter(game, id, characters) === characterId
	);
}

/**
 * The seats whose player uses the character's own tokens: its owners, or while no seat is
 * that character, the players who hold its ability without its token (the Hermit uses the
 * other Outsiders' reminder tokens, and its own 1, 2 and 3 only when it duplicates an
 * in-play Outsider: https://wiki.bloodontheclocktower.com/Hermit).
 */
function tokenUsers(game: Game, characterId: CharacterId, characters: CharacterLookup): SeatId[] {
	const owners = ownerSeats(game, characterId, characters);
	if (owners.length > 0) return owners;
	return game.seating.filter((id) =>
		heldAbilitiesOf(game, id, characters).some((h) => h.characterId === characterId)
	);
}

function seatsWith(game: Game, characterId: CharacterId, label: string): SeatId[] {
	return game.seating.filter((id) =>
		game.seats[id].reminders.some((r) => r.characterId === characterId && r.label === label)
	);
}

/** The seats a neighbour rule counts from: the owner's, a token's holder's, or a type's. */
function neighbourCentres(
	game: Game,
	characterId: CharacterId,
	near: NeighbourRule,
	characters: CharacterLookup
): SeatId[] {
	if (near.ofType)
		return game.seating.filter(
			(id) =>
				typeOf(game, id, characters) === near.ofType ||
				registrations(game, characters).some(
					(r) => r.seatId === id && r.types.includes(near.ofType!)
				)
		);
	return near.of === 'self'
		? ownerSeats(game, characterId, characters)
		: seatsWith(game, characterId, near.of);
}

/**
 * The seats a token marking neighbours belongs on as the game stands: the nearest each way,
 * as its rule counts them, from each seat the rule counts from (`centres`, when given, in
 * place of every owner: the token's own copy of the character). Only where they sit counts:
 * the rule's other conditions (the Tea Lady's "both good") are judged by `reminderTargetMisses`.
 * Undefined for a token whose rule has no `neighbour`.
 */
export function neighbourSeats(
	game: Game,
	reminder: Reminder,
	characters: CharacterLookup,
	centres?: readonly SeatId[]
): SeatId[] | undefined {
	const near = targetRule(game, reminder, characters)?.neighbour;
	if (!near) return undefined;
	const from = centres ?? neighbourCentres(game, reminder.characterId, near, characters);
	return [...new Set(from.flatMap((id) => neighbours(game, id, near, characters)))];
}

/** The nearest seat each way from `from` that the rule counts as a neighbour. */
function neighbours(
	game: Game,
	from: SeatId,
	rule: NeighbourRule,
	characters: CharacterLookup
): SeatId[] {
	const skip = (id: SeatId) =>
		(rule.alive === true && registersAsDead(game, id, characters)) ||
		(rule.type !== undefined && typeOf(game, id, characters) !== rule.type) ||
		(rule.alignment !== undefined && alignmentOf(game, id) !== rule.alignment);
	return aliveNeighbours(game, from, characters, skip);
}

/**
 * Whether the information a character's player was given may be false: they are really
 * another character (the Drunk, Lunatic or Marionette shown it), or drunk or poisoned
 * (https://wiki.bloodontheclocktower.com/Drunk, https://wiki.bloodontheclocktower.com/Poisoner).
 */
function mayBeFalse(
	game: Game,
	seatId: SeatId,
	characterId: CharacterId,
	characters: CharacterLookup
): boolean {
	if (trueCharacter(game, seatId, characters) !== characterId) return true;
	return abilityState(game, seatId, characters).impairments.length > 0;
}

/**
 * Whether `seatId` fits the token's rule. A seat always fits a token with no rule. Rules
 * that depend on the owner (its seat, alignment or neighbours) are skipped while the
 * owner isn't in play, so nothing is flagged that can't be judged. `past` is the token's
 * earlier picks from the game's log (`pickHistory`), for `differsFrom`; without it that
 * check is skipped.
 */
export function reminderTargetMisses(
	game: Game,
	reminder: Reminder,
	seatId: SeatId,
	characters: CharacterLookup,
	past?: PastPicks
): TargetMiss[] {
	if (!Object.hasOwn(game.seats, seatId)) return [];
	const chosen = choiceJinx(game, reminder, seatId, characters);
	const jinxed: TargetMiss[] = chosen ? [chosen] : [];
	const rule = targetRule(game, reminder, characters);
	if (!rule) return jinxed;
	if (rule.global) return ['global'];

	const owners = ownerSeats(game, reminder.characterId, characters);
	if (rule.info && owners.some((id) => mayBeFalse(game, id, reminder.characterId, characters)))
		return jinxed;
	const misses: TargetMiss[] = [...jinxed];
	const users =
		rule.seat === 'self' || rule.seat === 'other'
			? tokenUsers(game, reminder.characterId, characters)
			: owners;
	const isOwner = users.includes(seatId);
	if (rule.seat === 'self' && users.length > 0 && !isOwner) misses.push('not-self');
	if (rule.seat === 'other' && isOwner) misses.push('self');

	// An ability that detects or affects a type or alignment also sees what the player may
	// register as: the Recluse an evil Minion or Demon, the Spy a good Townsfolk or Outsider
	// (Trevor, 2026-10-18 for info tokens, 2026-10-27 for every token;
	// https://wiki.bloodontheclocktower.com/Recluse, https://wiki.bloodontheclocktower.com/Spy).
	const registered =
		rule.types || rule.alignment === 'good' || rule.alignment === 'evil'
			? registrations(game, characters).find((r) => r.seatId === seatId)
			: undefined;
	if (rule.types) {
		const type = typeOf(game, seatId, characters);
		const types = registered?.types ?? (type === undefined ? [] : [type]);
		if (type !== undefined && !types.some((t) => rule.types!.includes(t))) misses.push('type');
	}
	if (rule.shown) {
		const shown = game.seats[seatId].characterId;
		const type = shown === undefined ? undefined : characters.get(shown)?.type;
		if (type !== undefined && !rule.shown.includes(type)) misses.push('type');
	}
	if (rule.characters) {
		const id = trueCharacter(game, seatId, characters);
		if (id !== undefined && !rule.characters.includes(id)) misses.push('character');
	}
	if (rule.alignment) {
		const alignment = alignmentOf(game, seatId);
		if (alignment !== undefined) {
			if (rule.alignment === 'good' || rule.alignment === 'evil') {
				const alignments = registered?.alignments ?? [alignment];
				if (!alignments.includes(rule.alignment)) misses.push('alignment');
			} else {
				const ownerAlignments = owners
					.map((id) => alignmentOf(game, id))
					.filter((a) => a !== undefined);
				const fitsOne = ownerAlignments.some((a) =>
					rule.alignment === 'same' ? a === alignment : a !== alignment
				);
				if (ownerAlignments.length > 0 && !fitsOne) misses.push('alignment');
			}
		}
	}
	if (rule.sameAlignmentAs) {
		const alignment = alignmentOf(game, seatId);
		const self = 'reminderId' in reminder ? (reminder as ReminderInstance).reminderId : undefined;
		const others = game.seating
			.filter((id) =>
				game.seats[id].reminders.some(
					(r) =>
						r.characterId === reminder.characterId &&
						r.label === rule.sameAlignmentAs &&
						r.reminderId !== self
				)
			)
			.map((id) => alignmentOf(game, id))
			.filter((a) => a !== undefined);
		if (alignment !== undefined && others.some((a) => a !== alignment)) misses.push('alignment');
	}
	if (rule.alignmentCounts) {
		const alignment = alignmentOf(game, seatId);
		const max = isGoodOrEvil(alignment) ? rule.alignmentCounts[alignment] : undefined;
		if (max !== undefined) {
			const self = 'reminderId' in reminder ? (reminder as ReminderInstance).reminderId : undefined;
			const placed = game.seating
				.filter((id) => alignmentOf(game, id) === alignment)
				.flatMap((id) => game.seats[id].reminders)
				.filter(
					(r) =>
						r.characterId === reminder.characterId &&
						r.label === reminder.label &&
						r.reminderId !== self
				).length;
			if (placed >= max) misses.push('alignment');
		}
	}
	if (rule.maxPlaced !== undefined) {
		const self = 'reminderId' in reminder ? (reminder as ReminderInstance).reminderId : undefined;
		const placed = game.seating
			.flatMap((id) => game.seats[id].reminders)
			.filter(
				(r) =>
					r.characterId === reminder.characterId &&
					r.label === reminder.label &&
					r.reminderId !== self
			).length;
		if (placed >= rule.maxPlaced) misses.push('max-placed');
	}
	if (rule.life) {
		const dead = game.seats[seatId].dead;
		if (rule.life === 'alive' ? dead : !dead) misses.push('life');
	}
	if (rule.neighbour) {
		const near = rule.neighbour;
		const from = neighbourCentres(game, reminder.characterId, near, characters);
		if (from.length > 0) {
			const fits = from.some((id) => {
				const seats = neighbours(game, id, near, characters);
				if (!seats.includes(seatId)) return false;
				// Both neighbours must fit (the Tea Lady protects only while both are good).
				return (
					!near.both ||
					seats.every((s) => !rule.alignment || rule.alignment === alignmentOf(game, s))
				);
			});
			if (!fits) misses.push('neighbour');
		}
	}
	const labels = game.seats[seatId].reminders
		.filter((r) => r.characterId === reminder.characterId)
		.map((r) => r.label);
	if (rule.withLabel && !labels.includes(rule.withLabel)) misses.push('with-label');
	if (rule.notWithLabel && labels.includes(rule.notWithLabel)) misses.push('not-with-label');
	if (rule.differsFrom && past) {
		const miss = earlierPickMiss(game, reminder, seatId, characters, rule.differsFrom, past);
		if (miss) misses.push(miss);
	}
	if (
		rulesFor(game, reminder.characterId, characters)?.carrierIsDemon === reminder.label &&
		carrierJinx(game, reminder.characterId, seatId, characters)
	)
		misses.push('jinx');
	else if (
		rulesFor(game, reminder.characterId, characters)?.becomes?.token === reminder.label &&
		secondDemonPartner(game, reminder.characterId, seatId, characters)
	)
		misses.push('jinx');
	return misses;
}

/** Which earlier picks `from` names, and the miss for a repeat of one of them. */
const EARLIER: Record<
	DiffersFrom['from'],
	{ picks: (picks: readonly Pick[], past: PastPicks) => readonly Pick[]; miss: TargetMiss }
> = {
	'last-night': {
		picks: (picks, past) => picks.filter((p) => p.night === past.tonight - 1),
		miss: 'last-night'
	},
	previous: { picks: (picks) => picks.slice(-1), miss: 'previous-pick' },
	every: { picks: (picks) => picks, miss: 'earlier-pick' }
};

/**
 * Whether putting the token on `seatId` repeats an earlier pick its rule rules out: the same
 * player, or (`by: type`) a player of the type that pick's player had when picked.
 */
function earlierPickMiss(
	game: Game,
	reminder: Reminder,
	seatId: SeatId,
	characters: CharacterLookup,
	{ by, from }: DiffersFrom,
	past: PastPicks
): TargetMiss | undefined {
	const { picks, miss } = EARLIER[from];
	const earlier = picks(past.of(reminder), past);
	const type = by === 'type' ? typeOf(game, seatId, characters) : undefined;
	const repeat =
		by === 'player'
			? earlier.some((p) => p.seatId === seatId)
			: type !== undefined && earlier.some((p) => typeOf(p.game, p.seatId, characters) === type);
	return repeat ? miss : undefined;
}

/** Every seat in seating order, with why it doesn't fit (empty when it does). */
export function reminderTargets(
	game: Game,
	reminder: Reminder,
	characters: CharacterLookup,
	past?: PastPicks
): TargetFit[] {
	return game.seating.map((seatId) => ({
		seatId,
		misses: reminderTargetMisses(game, reminder, seatId, characters, past)
	}));
}
