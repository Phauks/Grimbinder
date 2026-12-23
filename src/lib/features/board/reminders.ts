/**
 * What the reminders picker offers: reminders of characters in play, several at a time,
 * with recent reminders first. Reminder tokens come from TPI's data: a character's
 * `reminders` and `remindersGlobal` while it is in play (`reminderGroups` has the exceptions).
 */
import { typeStepsInPlay } from '#lib/core/rules/night/type-step.ts';
import { ownReminders } from '#lib/core/rules/reminders/own-reminders.ts';
import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
import type { Character, CharacterId, ReminderLabel } from '#lib/core/data/index.ts';
import { isCustomCharacter } from '#lib/core/data/character-type.ts';
import {
	borrowedAbilities,
	borrowedCopyHolder,
	reminderHolders
} from '#lib/core/rules/abilities/borrowed-abilities.ts';
import { rulesOf } from '#lib/core/data/rules-of.ts';
import { actsTwice } from '#lib/core/rules/abilities/acts-twice.ts';
import { chosenCount, chosenToken } from '#lib/core/rules/abilities/chosen-count.ts';
import { gainedAbilities } from '#lib/core/rules/abilities/gained-abilities.ts';
import { reminderOffered } from '#lib/core/rules/reminders/reminder-targets.ts';
import { type Night } from '#lib/core/model/overrides.ts';
import { type NightStep } from '#lib/core/rules/night/night-order.ts';
import { isBagDisabled, isNotDealt } from '#lib/core/rules/setup/bag-characters.ts';
import { placeholderRulesOf } from '#lib/core/rules/night/night-text.ts';
import {
	GENERIC_REMINDER_ID,
	charactersInPlay,
	scriptCharacterIds,
	trueCharacter,
	type CharacterLookup,
	type Game,
	type GenericLook,
	type Reminder,
	type ReminderId,
	type ReminderInstance,
	type SeatId
} from '#lib/core/model/index.ts';

export interface ReminderGroup {
	character: Character;
	/** Distinct labels, alphabetically with numbers in order (`byLabel`). */
	labels: string[];
}

function unique(labels: readonly string[]): string[] {
	return [...new Set(labels)];
}

/**
 * Reminder groups for a game: only characters in play offer reminders. In play means a
 * token on a seat, a seat's true character (the Drunk, Marionette, Philosopher or Alchemist
 * marked by its "Is The …" reminder), the Fabled and Loric, and an ability a seat has
 * gained (the Pixie's Townsfolk). A character never dealt to anyone (Lil' Monsta) is in play
 * with no token of its own, so its global reminders are offered whenever it is on the script.
 * Others only on the script offer nothing (Trevor, 2026-10-16: Catfishing offered "Is The
 * Philosopher" with no Philosopher in play). The Drunk and Marionette are in play once the
 * bag holds them, or a seat is one; with tokens given out by hand and no bag, once a seat
 * has a token. Never on an empty board (Trevor, 2026-10-18: "Is The Drunk" was offered
 * before the bag was set up).
 */
export function reminderGroups(game: Game, characters: CharacterLookup): ReminderGroup[] {
	const inPlay = [
		...new Set([
			...charactersInPlay(game),
			...game.seating.flatMap((seatId) => trueCharacter(game, seatId, characters) ?? []),
			...ruleCharacterIds(game),
			...gainedAbilities(game, characters).map((gained) => gained.characterId),
			// A step a whole type shares brings its tokens, though nobody holds its character.
			...typeStepsInPlay(game, characters),
			// Anyone's borrowed ability brings its tokens (M50): Gain ability, the Boffin's, the
			// Philosopher's, the Plague Doctor's Minion.
			...borrowedAbilities(game, characters).keys()
		])
	];
	const script = scriptCharacterIds(game.script);
	const bag = game.bag;
	const inBag = new Set(
		bag
			? [
					...Object.values(bag.tiles).flatMap((t) => t.reminders.map((r) => r.characterId)),
					...(bag.unseated ?? []).map((r) => r.characterId)
				]
			: []
	);
	const byHand = !bag && charactersInPlay(game).length > 0;
	const onScript = script.filter((id) => {
		const character = characters.get(id);
		if (inPlay.includes(id) || character === undefined || !isBagDisabled(character)) return false;
		return isNotDealt(character) || inBag.has(id) || byHand;
	});
	const groups: ReminderGroup[] = [];
	for (const id of [...inPlay, ...onScript]) {
		const character = characters.get(id);
		if (!character) continue;
		const own = ownReminders(character);
		const labels = inPlay.includes(id)
			? unique([...own.reminders, ...own.remindersGlobal])
			: unique(own.remindersGlobal);
		if (labels.length > 0) groups.push({ character, labels: labels.sort(byLabel) });
	}
	// In script order, then characters off the script by name (Trevor, 2026-10-16).
	const at = (id: CharacterId) => {
		const i = script.indexOf(id);
		return i < 0 ? script.length : i;
	};
	return groups.sort(
		(a, b) => at(a.character.id) - at(b.character.id) || byLabel(a.character.name, b.character.name)
	);
}

/** Reminder names alphabetically, with numbers in order: "Drunk 2" before "Drunk 10". */
export const byLabel = (a: string, b: string): number =>
	a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/**
 * How many of each reminder token the game has. A token can be on the board once, unless
 * the game gives more: a label listed more than once in TPI's data, or its character in
 * play more than once (two seats, a seat and its true character, or a player with its ability
 * besides their own: M68). An extra copy the
 * Storyteller added (`canAddCopy`) counts while it is on the board, and so does one added to the
 * bank (`bank`). Keyed by `reminderKey`;
 * a reminder not in the map has one copy.
 */
export function reminderCopies(
	game: Game,
	characters: CharacterLookup,
	copies: ReadonlySet<ReminderId> = NO_COPIES,
	bank: ReadonlyMap<string, number> = NO_BANK
): Map<string, number> {
	const total = listedCopies(game, characters);
	// Copies the Storyteller added to the bank (Duplicate reminder, Trevor 2026-10-20).
	for (const [key, n] of bank) total.set(key, (total.get(key) ?? 1) + n);
	const placed = new Map<string, number>();
	for (const r of counted(game, copies, characters))
		placed.set(reminderKey(r), (placed.get(reminderKey(r)) ?? 0) + 1);
	for (const [key, n] of placed) if (n > (total.get(key) ?? 1)) total.set(key, n);
	return total;
}

/** The copies the game gives, before any extra the Storyteller added (`reminderCopies`). */
function listedCopies(game: Game, characters: CharacterLookup): Map<string, number> {
	// Each seat holding the character, and each with its ability besides their own (M68). A
	// player whose ability works twice tonight has a second set (the Barista's Acts Twice:
	// the Cerenovus makes two players mad, Trevor 2026-12-17).
	const inPlay = new Map<string, number>(
		[...reminderHolders(game, characters)].map(([id, seats]) => [
			id,
			seats.length + seats.filter((s) => actsTwice(game, s, characters)).length
		])
	);
	for (const id of ruleCharacterIds(game)) inPlay.set(id, (inPlay.get(id) ?? 0) + 1);

	const total = new Map<string, number>();
	for (const group of reminderGroups(game, characters)) {
		const { character } = group;
		for (const label of group.labels) {
			const reminder = { characterId: character.id, label };
			const holders = Math.max(1, inPlay.get(character.id) ?? 0);
			const listed = copiesEach(game, character, label) * holders;
			// Any number: those placed, and one more each to place, up to every player.
			const any = chosenOf(game, character, label) === 'any';
			const more = any
				? Math.min(placedCount(game, reminder) + holders, game.seating.length * holders)
				: 0;
			total.set(reminderKey(reminder), Math.max(listed, more));
		}
	}
	return total;
}

/** How many players this reminder's character chooses with it (`chooses`), if it marks them. */
function chosenOf(game: Game, character: Character, label: string): number | 'any' | undefined {
	const rules = character.rules;
	if (!rules?.chooses || chosenToken(character, rules) !== label) return undefined;
	return chosenCount(game, rules.chooses);
}

/**
 * The copies of a reminder each player with the character has: those its data lists, or as many
 * as the players it chooses tonight (Trevor, 2026-12-23), if that is more.
 */
function copiesEach(game: Game, character: Character, label: string): number {
	const listed = [...character.reminders, ...character.remindersGlobal].filter(
		(l) => l === label
	).length;
	const chosen = chosenOf(game, character, label);
	return typeof chosen === 'number' ? Math.max(listed, chosen) : listed;
}

const placedCount = (game: Game, { characterId, label }: Reminder): number =>
	onBoard(game).filter((r) => r.characterId === characterId && r.label === label).length;

/**
 * The reminders on the board beyond the copies the game gives (a Duplicate, or Add another
 * for a script's own character): the latest placed of each token. The board marks them as
 * unusual (Trevor, 2026-10-18), never blocks them.
 */
export function extraReminders(
	game: Game,
	characters: CharacterLookup,
	copies: ReadonlySet<ReminderId> = NO_COPIES
): Set<ReminderId> {
	const listed = listedCopies(game, characters);
	const seen = new Map<string, number>();
	const out = new Set<ReminderId>();
	for (const r of onBoard(game)) {
		// The generic reminder has no limit, so no copy of it is ever unusual; nor has a
		// character whose tokens never run out (the Bootlegger's).
		if (isGeneric(r) || hasUnlimitedReminders(r.characterId, characters)) continue;
		// Nor is one marking a share of the players, whose number falls as they die.
		if (hasChangingCopies(r, characters)) continue;
		if (copies.has(r.reminderId)) {
			out.add(r.reminderId);
			continue;
		}
		const key = reminderKey(r);
		const n = (seen.get(key) ?? 0) + 1;
		seen.set(key, n);
		if (n > (listed.get(key) ?? 1)) out.add(r.reminderId);
	}
	return out;
}

/**
 * Whether the Storyteller may add another copy of a reminder once every listed copy is
 * placed (Trevor, 2026-10-17): a script's own character may need more than its JSON lists,
 * like Fall of Rome's Cleopatra, whose ability chooses two players but lists one "Chosen".
 */
export function canAddCopy(character: Character | undefined): boolean {
	return character !== undefined && isCustomCharacter(character);
}

/** Whether the copies of a reminder follow the players alive or dead (`chooses` a share). */
function hasChangingCopies(reminder: Reminder, characters: CharacterLookup): boolean {
	const character = characters.get(reminder.characterId);
	const chooses = character?.rules?.chooses;
	if (!character || typeof chooses?.count !== 'string') return false;
	return chosenToken(character, character.rules) === reminder.label;
}

/** How many of each reminder token are left to place (`reminderCopies` less those placed). */
export function reminderCopiesLeft(
	game: Game,
	characters: CharacterLookup,
	copies: ReadonlySet<ReminderId> = NO_COPIES,
	bank: ReadonlyMap<string, number> = NO_BANK
): Map<string, number> {
	const left = reminderCopies(game, characters, copies, bank);
	for (const r of counted(game, copies, characters)) {
		const key = reminderKey(r);
		left.set(key, (left.get(key) ?? 1) - 1);
	}
	return left;
}

const NO_COPIES: ReadonlySet<ReminderId> = new Set();
const NO_BANK: ReadonlyMap<string, number> = new Map();

/** The generic ∞ reminder (core's GENERIC_REMINDER_ID): any number, belonging to no one. */
export const isGeneric = (reminder: Pick<Reminder, 'characterId'>): boolean =>
	reminder.characterId === GENERIC_REMINDER_ID;

/**
 * Whether a character's reminder tokens never run out (`unlimitedReminders` in its rules: the
 * Bootlegger's, Trevor 2026-11-12): the bank keeps one of each in its ∞ stretch.
 */
export const hasUnlimitedReminders = (
	characterId: CharacterId,
	characters: CharacterLookup
): boolean => rulesOf(characterId, characters)?.unlimitedReminders === true;

/**
 * The look of a new ∞ token made from a reminder dragged onto "+ New token" (Trevor,
 * 2026-10-27): a generic reminder's or ∞ token's own look; any other reminder's words, with
 * the reminder itself for its character's art and the seats it fits.
 */
export function copiedLook(reminder: Reminder & GenericLook): GenericLook {
	if (!isGeneric(reminder)) {
		const { characterId, label } = reminder;
		return { note: label, like: { characterId, label } };
	}
	const { note, symbol, symbolColour, symbolFill, like, countsUp } = reminder;
	return { note, symbol, symbolColour, symbolFill, like, countsUp };
}

/**
 * Whether a placed ∞ copy still looks like an ∞ token (its words, symbol, colour and fill):
 * the copies that deleting the token can take off the seats too (Trevor, 2026-11-10, option B).
 * Copies are not linked to their token, so one changed since it was placed is left alone.
 */
export function looksLike(placed: GenericLook, token: GenericLook): boolean {
	return (
		(placed.note ?? '') === (token.note ?? '') &&
		(placed.symbol ?? '') === (token.symbol ?? '') &&
		placed.symbolColour === token.symbolColour &&
		!!placed.symbolFill === !!token.symbolFill
	);
}

/** The reminder a token stands for when marking seats: the one a generic copy copies. */
export const handReminder = (reminder: Reminder & GenericLook): Reminder =>
	reminder.like ?? reminder;

/** A reminder token's words in a sentence or heading: a generic one with no text shows ∞. */
export const tokenLabel = (reminder: ReminderInstance | Reminder): ReminderLabel =>
	reminderWords(reminder) || ((isGeneric(reminder) ? '∞' : '') as ReminderLabel);

/**
 * The words on a reminder token: its label, or a generic reminder's own text, else the label
 * a setup suggestion gave it (the Damsel's jinxed Poisoned, `setupReminders`).
 */
export const reminderWords = (reminder: ReminderInstance | Reminder): ReminderLabel =>
	isGeneric(reminder)
		? ((('note' in reminder && reminder.note) || reminder.label || '') as ReminderLabel)
		: reminder.label;

/**
 * The reminders on the board that come from the game's tokens: a duplicate made with ⋯ >
 * Duplicate reminder is a new token (Trevor, 2026-10-18), so it never uses up a copy the
 * bank still holds, and neither does a token that never runs out (`hasUnlimitedReminders`).
 */
function counted(
	game: Game,
	copies: ReadonlySet<ReminderId>,
	characters: CharacterLookup
): ReminderInstance[] {
	return onBoard(game).filter(
		(r) =>
			!copies.has(r.reminderId) &&
			!isGeneric(r) &&
			!hasUnlimitedReminders(r.characterId, characters)
	);
}

/** Every reminder on the board: on seats, on Fabled and Loric, and loose. */
export function onBoard(game: Game): ReminderInstance[] {
	return [
		...game.seating.flatMap((seatId) => game.seats[seatId].reminders),
		...Object.values(game.ruleReminders).flat(),
		...game.looseReminders
	];
}

/** A reminder as a stable key, for the recent list. */
export function reminderKey(reminder: Reminder): string {
	return JSON.stringify([reminder.characterId, reminder.label]);
}

export interface BankReminder {
	characterId: CharacterId;
	label: string;
	/** Copies not yet on the board. */
	left: number;
	/**
	 * How many of those are beyond the copies the game gives (a Duplicate): placed last, and
	 * marked as unusual in the bank as on the board (Trevor, 2026-10-22).
	 */
	extra: number;
	/** Used by the night step being walked through: first in the bank, and marked. */
	now: boolean;
}

/** The reminders a character's night step puts on players that night. */
export interface StepReminders {
	characterId: CharacterId;
	labels: readonly string[];
}

/**
 * The reminders a character places at its step on `night` (Trevor, 2026-10-16: "only
 * highlight a token if it could be used that night"), from what each `:reminder:` in TPI's
 * night text means (its `reminderPlaceholders` rule). A step whose text handles no token places none:
 * the Grandmother's Dead token is never used on the first night. A script's own character
 * without that rule has no such data, so all of its reminders count (`character`; Trevor, 2026-10-17, Fall of
 * Rome's Merchant).
 */
export function stepReminders(
	characterId: CharacterId,
	night: Night,
	character: Character | undefined
): StepReminders {
	const rules = character && placeholderRulesOf(character);
	const known = rules?.first !== undefined || rules?.other !== undefined;
	if (!known && character)
		return {
			characterId,
			labels: [...new Set([...character.reminders, ...character.remindersGlobal])]
		};
	const entries = rules?.[night] ?? [];
	const labels = entries.flatMap((e) =>
		e.tokens.filter((t) => t.action === 'place').map((t) => t.label)
	);
	return { characterId, labels: [...new Set(labels)] };
}

/**
 * The character whose tokens a night step places: a gained or held ability's step runs that
 * character's ability, so its tokens, not its holder's (M50, Trevor 2026-11-04: "if a character
 * also has the ability of a character, we need to make sure we have the reminder tokens").
 */
export function stepTokenCharacter(
	step: Pick<NightStep, 'character' | 'gained'>,
	characters: CharacterLookup
): Character | undefined {
	return step.gained ? (characters.get(step.gained.characterId) ?? step.character) : step.character;
}

/** The reminders a walked-through step puts first in the bank: its token character's. */
export function stepFocusOf(
	step: Pick<NightStep, 'character' | 'gained'>,
	night: Night,
	characters: CharacterLookup
): StepReminders | undefined {
	const of = stepTokenCharacter(step, characters);
	return of ? stepReminders(of.id, night, of) : undefined;
}

/**
 * The reminder bank once setup is over (Trevor, 2026-10-16): every reminder of a character
 * in play that still has a copy off the board, in the picker's order, with the reminders the
 * walked-through step uses tonight (`focus`) first, unless `front` is false.
 */
export function bankReminders(
	game: Game,
	characters: CharacterLookup,
	focus?: StepReminders,
	front = true,
	copies: ReadonlySet<ReminderId> = NO_COPIES,
	bank: ReadonlyMap<string, number> = NO_BANK
): BankReminder[] {
	const left = reminderCopiesLeft(game, characters, copies, bank);
	const total = reminderCopies(game, characters, copies, bank);
	const listed = listedCopies(game, characters);
	const out: BankReminder[] = [];
	for (const { character, labels } of reminderGroups(game, characters)) {
		for (const label of labels) {
			// A token that doesn't exist in this game yet (the Village Idiot's Drunk with one).
			if (!reminderOffered(game, { characterId: character.id, label }, characters)) continue;
			const key = reminderKey({ characterId: character.id, label });
			const n = left.get(key) ?? 1;
			const now = focus?.characterId === character.id && focus.labels.includes(label);
			// The copies the game still gives go first; the rest of the bank's are extras.
			const placed = (total.get(key) ?? 1) - n;
			const given = Math.max(0, (listed.get(key) ?? 1) - placed);
			const extra = Math.max(0, n - given);
			if (n > 0) out.push({ characterId: character.id, label, left: n, extra, now });
		}
	}
	return front ? [...out.filter((r) => r.now), ...out.filter((r) => !r.now)] : out;
}

/**
 * Whose copies a reminder's tokens still in the bank are (Trevor, 2026-10-19: two Imps, one
 * good and one evil, each have their own tokens in their own colour), and each player who
 * has its ability besides their own has theirs (M68, `reminderHolders`). With the character
 * on one seat or none they belong to no one, unless that one seat borrows it. Otherwise each seat holding it has the copies the
 * character lists, less those it has on the board; a token placed before owners were kept
 * counts against the first seat with one left. Any more than that (a copy the Storyteller
 * added) go to the first seat, and any fewer come off the last.
 */
export function bankOwners(
	game: Game,
	characters: CharacterLookup,
	reminder: Reminder,
	left: number,
	copies: ReadonlySet<ReminderId> = NO_COPIES,
	given?: ReadonlyMap<CharacterId, readonly SeatId[]>
): { ownerSeatId?: SeatId; count: number }[] {
	const holders = (given ?? reminderHolders(game, characters)).get(reminder.characterId) ?? [];
	const character = characters.get(reminder.characterId);
	// One holder has its own copies only when it borrows the ability (M68): its icon marks them.
	const borrows =
		holders.length === 1 &&
		borrowedCopyHolder(
			game,
			{ characterId: reminder.characterId, ownerSeatId: holders[0] },
			characters
		) !== undefined;
	if ((holders.length < 2 && !borrows) || !character) return [{ count: left }];
	// Any number: each has one more to place, whatever they have placed.
	if (chosenOf(game, character, reminder.label) === 'any' && left >= holders.length)
		return holders.map((ownerSeatId, i) => ({
			ownerSeatId,
			count: i ? 1 : left - holders.length + 1
		}));
	const listed = copiesEach(game, character, reminder.label);
	const quota = new Map(holders.map((s) => [s, Math.max(1, listed)]));
	const key = reminderKey(reminder);
	let unowned = 0;
	for (const r of counted(game, copies, characters)) {
		if (reminderKey(r) !== key) continue;
		const owner = r.ownerSeatId;
		const own = owner === undefined ? undefined : quota.get(owner);
		if (owner === undefined || own === undefined) unowned += 1;
		else quota.set(owner, own - 1);
	}
	for (; unowned > 0; unowned--) {
		const first = holders.find((s) => (quota.get(s) ?? 0) > 0);
		if (first) quota.set(first, (quota.get(first) ?? 0) - 1);
	}
	const out = holders.map((ownerSeatId) => ({
		ownerSeatId,
		count: Math.max(0, quota.get(ownerSeatId) ?? 0)
	}));
	let extra = left - out.reduce((n, o) => n + o.count, 0);
	if (extra > 0) out[0].count += extra;
	for (let i = out.length - 1; extra < 0 && i >= 0; i--) {
		const take = Math.min(out[i].count, -extra);
		out[i].count -= take;
		extra += take;
	}
	return out.filter((o) => o.count > 0);
}

/**
 * A placed reminder's look, for a `BoardReminder` off the board (a seat's sheet, a dialog
 * about it) or one in hand before it is placed: its words and, for a generic ∞ token, its
 * symbol or copied art.
 */
export function placedLook(
	reminder: Omit<ReminderInstance, 'reminderId'>,
	characters: ReadonlyMap<CharacterId, Character>
) {
	return {
		label: reminderWords(reminder),
		infinite: isGeneric(reminder),
		symbol: reminder.symbol,
		symbolColour: reminder.symbolColour,
		symbolFill: reminder.symbolFill,
		art: reminder.like ? characters.get(reminder.like.characterId) : undefined,
		character: characters.get(reminder.characterId)
	};
}

/** One copy of a character's reminder token: its label, and where it is if placed. */
export interface TokenRow {
	label: ReminderLabel;
	at?: { seatId: SeatId; reminderId: string };
	key: string;
	/** Which copy of its label, from 0. */
	copy: number;
}

/**
 * A character's own reminder tokens, one row per copy the game has (the Mathematician's five
 * "Abnormal", Trevor 2026-10-17), each with the seat it is on, in seating order: what a night
 * step and a day row list to place, move or take off (Trevor, 2026-11-16: day like night).
 * Tokens that never run out (`unlimitedReminders`) list each placed copy and one empty row,
 * not TPI's count (Trevor, 2026-11-19: the Amnesiac's three "?" before any was placed).
 */
export function tokenRows(
	game: Game,
	character: Character,
	total: ReadonlyMap<string, number>
): TokenRow[] {
	return [...new Set(ownReminders(character).reminders)].flatMap((label) => {
		const on = game.seating.flatMap((seatId) =>
			game.seats[seatId].reminders
				.filter((x) => x.characterId === character.id && x.label === label)
				.map((r) => ({ seatId, reminderId: r.reminderId }))
		);
		// Tokens that never run out (the Amnesiac's): those placed, and one more to place.
		const n = character.rules?.unlimitedReminders
			? on.length + 1
			: Math.max(total.get(reminderKey({ characterId: character.id, label })) ?? 1, on.length);
		return Array.from({ length: n }, (_, i) => ({
			label,
			at: on[i],
			copy: i,
			// eslint-disable-next-line grim/names-as-badges -- an identity key, never shown
			key: `${label}:${i}`
		}));
	});
}
