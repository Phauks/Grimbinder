/** What the engine's deciders share: limits, refusing a command, and the checks they use. */
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { ruleCharacterIds, typeIsRule } from '#lib/core/model/selectors.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { typeRole } from '#lib/core/data/ruleset/ports.ts';
import {
	defaultAlignment,
	type Alignment,
	type Character,
	type CharacterId,
	type Script
} from '#lib/core/data/index.ts';
import { COUNTER_TIMES, type CounterTime } from '#lib/core/data/parts/counter.ts';
import {
	GENERAL_DEATH_CAUSES,
	GENERIC_REMINDER_ID,
	REMINDER_NUMBER_MAX,
	REMINDER_NUMBER_MIN,
	isSymbolColour,
	symbolCharacter,
	isNumberSymbol,
	symbolNumber,
	getSeat,
	isKnownReminder,
	isOnScript,
	looseReminders,
	reminderHolder,
	replacedBy,
	ruleReminders,
	trueCharacter,
	type CharacterGuess,
	type CharacterLookup,
	type DayEntry,
	type DeathCause,
	type Game,
	type GenericLook,
	type Reminder,
	type ReminderInstance,
	type Seat,
	type SeatId,
	type Tile
} from '#lib/core/model/index.ts';
import { DAY_GROUPS } from '#lib/core/data/parts/day-reminders.ts';
import { guessLimit } from '#lib/core/rules/day/day-claims.ts';
import {
	extraNominationOpen,
	nominationsLeftThisGame,
	nominationsPerDay,
	storytellerNominates
} from '#lib/core/rules/day/nominations.ts';
import { keptFrom } from '#lib/core/rules/day/kept-from.ts';
import { remindersEndingOnDeath } from '#lib/core/rules/reminders/reminder-ends.ts';
import {
	type DayReminderOverride,
	type Night,
	type NightStepOverride
} from '#lib/core/model/overrides.ts';
import { typeStepsInPlay } from '#lib/core/rules/night/type-step.ts';
import { pretendTeamSource } from '#lib/core/rules/abilities/pretend.ts';
import { abilityState } from '#lib/core/rules/abilities/ability.ts';
import { borrowedAbilities } from '#lib/core/rules/abilities/borrowed-abilities.ts';
import { readInfoTokenCharacters } from '#lib/core/data/parts/info-token-characters.ts';
import { Issues } from '#lib/core/data/validate.ts';
import type { CommandOf, CommandType } from '../commands.ts';
import type { EngineContext } from '../context.ts';
import type { GameEvent } from '../events.ts';
import type { ErrorCode, WarningCode, EngineError } from '../decide.ts';

/** Turns one kind of command into its events, checking it against the game. */
export type Decider<T extends CommandType> = (
	game: Game,
	command: CommandOf<T>,
	ctx: EngineContext,
	warn: Warn
) => GameEvent[];
/** The deciders for some kinds of command, one each. */
export type Deciders<K extends CommandType> = { [T in K]: Decider<T> };

/** Longest name a bluff set can have. */
export const MAX_BLUFF_SET_NAME = 40;
/** Longest generic reminder symbol, in UTF-16 units: one emoji, flags and joined ones too. */
export const MAX_REMINDER_SYMBOL = 16;
/** The longest character id a character-icon symbol (`@id`) may name. */
const MAX_CHARACTER_ID = 64;

/** Base setup covers 5 to 15 players; more join as Travellers (https://wiki.bloodontheclocktower.com/Setup). */
export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 15;
/** A sanity cap on seats, far beyond any real table. */
export const MAX_SEATS = 40;

export class Refusal {
	constructor(readonly error: EngineError) {}
}

export function refuse(code: ErrorCode, message: string): never {
	throw new Refusal({ code, message });
}

export type Warn = (code: WarningCode, message: string, characters?: CharacterId[]) => void;

export function seatOf(game: Game, seatId: string): Seat {
	return getSeat(game, seatId) ?? refuse('unknown-seat', `no seat ${seatId}`);
}

export function characterOf(ctx: EngineContext, id: CharacterId): Character {
	return ctx.characters.get(id) ?? refuse('unknown-character', `no character ${id}`);
}

export function seatableCharacter(
	game: Pick<Game, 'script'>,
	ctx: EngineContext,
	id: CharacterId
): Character {
	const character = characterOf(ctx, id);
	if (typeIsRule(game, character.type)) {
		refuse('not-seatable', `${character.name} is a rule character and never goes on a seat`);
	}
	return character;
}

/** Characters in play: tokens, true characters and rule characters. */
/** True characters on seats, and the Fabled and Loric in play. */
export function trulyInPlay(game: Game, ctx: EngineContext): Set<CharacterId> {
	const ids = new Set<CharacterId>(ruleCharacterIds(game));
	for (const seatId of game.seating) {
		const truly = trueCharacter(game, seatId, ctx.characters);
		if (truly !== undefined) ids.add(truly);
	}
	return ids;
}

function inPlay(game: Game, ctx: EngineContext): Set<CharacterId> {
	const ids = new Set<CharacterId>(ruleCharacterIds(game));
	for (const seatId of game.seating) {
		const token = game.seats[seatId].characterId;
		if (token !== undefined) ids.add(token);
		const truly = trueCharacter(game, seatId, ctx.characters);
		if (truly !== undefined) ids.add(truly);
	}
	return ids;
}

/**
 * Characters the game holds that `script` lacks: seat tokens and true characters, reminder
 * tokens, bluffs and bag tiles. Types that join or are rules (Travellers, Fabled, Loric) need not
 * be on a script.
 */
export function offScript(game: Game, script: Script, ctx: EngineContext): CharacterId[] {
	const ids = inPlay(game, ctx);
	for (const seatId of game.seating) {
		for (const r of game.seats[seatId].reminders) ids.add(r.characterId);
	}
	for (const set of game.bluffs) for (const id of set) ids.add(id);
	for (const tile of Object.values(game.bag?.tiles ?? {})) {
		ids.add(tile.shows);
		ids.add(tile.grimoire);
		for (const r of tile.reminders) ids.add(r.characterId);
	}
	return [...ids].filter((id) => {
		// A generic reminder belongs to no character, so no script lists it (Trevor,
		// 2026-10-24: "generic is not on the script").
		if (id === GENERIC_REMINDER_ID) return false;
		const role = typeRole(rulesetOf(script), ctx.characters.get(id)?.type);
		const exempt = role === 'joins' || role === 'rule';
		return !exempt && !isOnScript(script, id);
	});
}

export function allowsDuplicates(character: Character): boolean {
	return character.special.some(
		(s) =>
			s.type === 'selection' &&
			(s.name === 'bag-duplicate' || s.name === 'good-duplicate' || s.name === 'evil-duplicate')
	);
}

/** The default alignment for a seat given its token and the reminders it carries. */
export function alignmentFromCharacters(
	token: Character,
	reminders: readonly Reminder[],
	ctx: EngineContext,
	ruleset: Ruleset
): Alignment | undefined {
	for (const reminder of reminders) {
		const source = replacedBy(reminder, ctx.characters);
		if (source) return defaultAlignment(source.type, ruleset);
	}
	return defaultAlignment(token.type, ruleset);
}

/**
 * The reminder a command asks for: its character and words, and whose copy it is when that
 * seat is still in the game (an unknown seat is dropped, not refused).
 */
export function reminderFrom(game: Game, reminder: Reminder): Reminder {
	const { characterId, label, ownerSeatId } = reminder;
	return ownerSeatId !== undefined && Object.hasOwn(game.seats, ownerSeatId)
		? { characterId, label, ownerSeatId }
		: { characterId, label };
}

/**
 * A bank ∞ token's look, tidied: trimmed text and symbol, nothing empty kept. Refuses a
 * symbol that is too long or a colour that isn't one of the theme's.
 */
export function genericLook(look: GenericLook | undefined): GenericLook {
	const out: GenericLook = {};
	const note = look?.note?.trim();
	const symbol = look?.symbol?.trim();
	if (note) out.note = note;
	if (symbol) {
		checkSymbol(symbol);
		out.symbol = symbol;
	}
	if (look?.symbolColour !== undefined) {
		if (!isSymbolColour(look.symbolColour))
			refuse('invalid-colour', `no symbol colour ${look.symbolColour}`);
		out.symbolColour = look.symbolColour;
	}
	if (look?.symbolFill === true) out.symbolFill = true;
	if (look?.countsUp !== undefined) {
		checkCountsUp(look.countsUp, out.symbol);
		out.countsUp = look.countsUp;
	}
	// Only a character's reminder: a copy of a generic one is its look alone.
	const like = look?.like;
	if (like && like.characterId !== GENERIC_REMINDER_ID)
		out.like = { characterId: like.characterId, label: like.label };
	return out;
}

/**
 * Refuses a generic reminder symbol that is too long, or a number (`#`) a number token cannot
 * show (`symbolNumber`).
 */
export function checkSymbol(symbol: string): void {
	const character = symbolCharacter(symbol);
	if (character !== undefined) {
		if (character.length > MAX_CHARACTER_ID)
			refuse('invalid-symbol', `a character id is at most ${MAX_CHARACTER_ID} characters`);
		return;
	}
	if (symbol.length > MAX_REMINDER_SYMBOL)
		refuse('invalid-symbol', `a symbol is at most ${MAX_REMINDER_SYMBOL} characters`);
	if (isNumberSymbol(symbol) && symbolNumber(symbol) === undefined)
		refuse('invalid-symbol', `a number is ${REMINDER_NUMBER_MIN} to ${REMINDER_NUMBER_MAX}`);
}

/**
 * The look a newly placed reminder starts with: a bank ∞ token's (`tokenId`, plan B9), else
 * the one given (the bank's # token, plan M35), which only a generic reminder can take.
 */
export function startLook(
	game: Game,
	reminder: Reminder,
	tokenId: string | undefined,
	look: GenericLook | undefined
): GenericLook {
	if (tokenId !== undefined) return tokenLook(game, tokenId);
	if (look === undefined) return {};
	if (reminder.characterId !== GENERIC_REMINDER_ID)
		refuse('invalid-look', 'only a generic reminder has a look of its own');
	return genericLook(look);
}

/** The look a copy of a bank ∞ token starts with (plan B9); none without a token. */
export function tokenLook(game: Game, tokenId: string | undefined): GenericLook {
	if (tokenId === undefined) return {};
	const token = game.genericTokens.find((t) => t.tokenId === tokenId);
	if (!token) refuse('unknown-token', `no ∞ token ${tokenId}`);
	const look: GenericLook = {};
	if (token.note !== undefined) look.note = token.note;
	if (token.symbol !== undefined) look.symbol = token.symbol;
	if (token.symbolColour !== undefined) look.symbolColour = token.symbolColour;
	if (token.symbolFill) look.symbolFill = true;
	if (token.like !== undefined) look.like = { ...token.like };
	if (token.countsUp !== undefined) look.countsUp = token.countsUp;
	return look;
}

/** Refuses a count-up time that isn't dawn or dusk, or one on a token that shows no number. */
export function checkCountsUp(countsUp: CounterTime, symbol: string | undefined): void {
	if (!COUNTER_TIMES.includes(countsUp)) refuse('invalid-counts-up', `no time ${countsUp}`);
	if (symbolNumber(symbol) === undefined)
		refuse('invalid-counts-up', 'only a number token counts up');
}

export function checkReminder(
	game: Game,
	reminder: Reminder,
	ctx: EngineContext,
	warn: Warn
): void {
	// The generic ∞ reminder belongs to no character and may be placed anywhere.
	if (reminder.characterId === GENERIC_REMINDER_ID) return;
	const character = characterOf(ctx, reminder.characterId);
	if (!isKnownReminder(character, reminder.label)) {
		warn('reminder-not-for-character', `${character.name} has no "${reminder.label}" reminder`);
		return;
	}
	const global = character.remindersGlobal.includes(reminder.label);
	// While a character that allows a pretend evil team is in play (the Atheist), the
	// Storyteller may use evil characters' reminder tokens
	// (https://wiki.bloodontheclocktower.com/Atheist).
	const pretendEvil =
		(character.type === 'minion' || character.type === 'demon') &&
		pretendTeamSource(game, ctx.characters) !== undefined;
	const available =
		inPlay(game, ctx).has(character.id) ||
		// Someone has its ability without being it (M50): Gain ability, the Boffin's.
		borrowedAbilities(game, ctx.characters).has(character.id) ||
		(global && isOnScript(game.script, character.id)) ||
		// Its step is every player's of its type, so its tokens are too (a lone Wolf Cub's kill).
		typeStepsInPlay(game, ctx.characters).includes(character.id) ||
		pretendEvil;
	if (!available) {
		warn('reminder-character-not-in-play', `${character.name} is not in play`);
	}
}

/** The reminder itself, from where `reminderHolder` found it. */
export function heldReminder(
	game: Game,
	from: NonNullable<ReturnType<typeof reminderHolder>>,
	reminderId: string
): ReminderInstance {
	const held =
		'seatId' in from
			? game.seats[from.seatId].reminders
			: 'characterId' in from
				? ruleReminders(game, from.characterId)
				: looseReminders(game);
	return held.find((r) => r.reminderId === reminderId)!;
}

/** A Fabled or Loric in play, to hold reminders; refused for anything else. */
export function ruleHolderOf(
	game: Game,
	ctx: EngineContext,
	characterId: CharacterId
): CharacterId {
	const character = characterOf(ctx, characterId);
	if (!ruleCharacterIds(game).includes(character.id)) {
		refuse(
			'rule-character-not-in-play',
			`${character.name} is not in play as {fabled_a} or {loric_one}`
		);
	}
	return character.id;
}

/**
 * Rule characters (Clocktower's Fabled and Loric) hold their own reminders; anything else is
 * allowed, with a caution (Trevor, 2026-10-17). Which types are rules is the game's (`typeIsRule`).
 */
export function warnIfNotRuleReminder(
	game: Pick<Game, 'script'>,
	reminder: Reminder,
	ctx: EngineContext,
	warn: Warn
): void {
	if (reminder.characterId === GENERIC_REMINDER_ID) return;
	const type = ctx.characters.get(reminder.characterId)?.type;
	if (!typeIsRule(game, type)) {
		warn(
			'reminder-not-from-rule-character',
			`${reminder.label} is not a rule character's reminder`
		);
	}
}

export function nextPosition(length: number, ctx: EngineContext): number {
	return Math.floor(ctx.random() * (length + 1));
}

export function shuffled<T>(items: readonly T[], ctx: EngineContext): T[] {
	const copy = [...items];
	for (let i = copy.length - 1; i > 0; i--) {
		const j = Math.floor(ctx.random() * (i + 1));
		[copy[i], copy[j]] = [copy[j], copy[i]];
	}
	return copy;
}

export function tileOf(game: Game, tileId: string): Tile {
	if (!game.bag) refuse('no-bag', 'there is no bag');
	return Object.hasOwn(game.bag.tiles, tileId)
		? game.bag.tiles[tileId]
		: refuse('unknown-tile', `no tile ${tileId}`);
}

/** A recorded death cause, checked: a general cause or a character that exists. */
export function deathCause(ctx: EngineContext, cause: DeathCause): DeathCause {
	if ((GENERAL_DEATH_CAUSES as readonly string[]).includes(cause)) return cause;
	return characterOf(ctx, cause).id;
}

function badOverride(message: string): never {
	return refuse('invalid-override', message);
}

function nonEmpty(value: unknown, name: string): string {
	if (typeof value !== 'string' || value.trim() === '') badOverride(`${name} must be text`);
	return value;
}

function textOf(value: unknown): string {
	if (typeof value !== 'string') badOverride('text must be a string');
	return value;
}

function nightOf(value: unknown): { night?: Night } {
	if (value === undefined) return {};
	if (value !== 'first' && value !== 'other') badOverride('night must be first or other');
	return { night: value };
}

function anchorOf(value: unknown): string | null {
	if (value === null) return null;
	return nonEmpty(value, 'after');
}

/** A night-order override, checked and copied field by field. */
export function nightOverride(o: NightStepOverride, ctx: EngineContext): NightStepOverride {
	const id = nonEmpty(o?.id, 'id');
	switch (o.kind) {
		case 'hide':
			return { kind: 'hide', id, ...nightOf(o.night) };
		case 'edit':
			return { kind: 'edit', id, text: textOf(o.text), ...nightOf(o.night) };
		case 'move':
			return { kind: 'move', id, after: anchorOf(o.after), ...nightOf(o.night) };
		case 'add': {
			const copy: NightStepOverride = {
				kind: 'add',
				id,
				text: textOf(o.text),
				after: anchorOf(o.after),
				...nightOf(o.night)
			};
			const title = o.title?.trim();
			if (title) copy.title = title;
			if (o.characterId !== undefined) copy.characterId = characterOf(ctx, o.characterId).id;
			if (o.infoTokenCharacters !== undefined) {
				const issues = new Issues();
				const fills = readInfoTokenCharacters(o.infoTokenCharacters, 'infoTokenCharacters', issues);
				if (!fills) badOverride(`info token fills: ${issues.list.join('; ')}`);
				copy.infoTokenCharacters = fills;
			}
			return copy;
		}
		default:
			return badOverride(`no night override kind ${String((o as { kind?: unknown })?.kind)}`);
	}
}

/** A day-reminder override, checked and copied field by field. */
export function dayOverride(
	game: Game,
	o: DayReminderOverride,
	ctx: EngineContext
): DayReminderOverride {
	const key = nonEmpty(o?.key, 'key');
	switch (o.kind) {
		case 'hide':
			return { kind: 'hide', key };
		case 'edit':
			return { kind: 'edit', key, text: textOf(o.text) };
		case 'add': {
			if (!(DAY_GROUPS as readonly string[]).includes(o.group)) {
				badOverride(`no day reminder group ${String(o.group)}`);
			}
			const copy: DayReminderOverride = { kind: 'add', key, group: o.group, text: textOf(o.text) };
			if (o.characterId !== undefined) copy.characterId = characterOf(ctx, o.characterId).id;
			if (o.seatId !== undefined) copy.seatId = seatOf(game, o.seatId).seatId;
			return copy;
		}
		default:
			return badOverride(`no day override kind ${String((o as { kind?: unknown })?.kind)}`);
	}
}

/** Checks an override index: `0 <= index < length`, or `<= length` when adding. */
export function overrideIndex(index: number, length: number, adding: boolean): number {
	const max = adding ? length : length - 1;
	if (!Number.isInteger(index) || index < 0 || index > max) {
		refuse(
			'invalid-position',
			max < 0 ? 'there are no overrides' : `index must be from 0 to ${max}`
		);
	}
	return index;
}

/** Overrides are plain JSON copied field by field, so equal JSON means equal overrides. */
export function sameOverride(a: object, b: object): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

/** Warns when an `add` override reuses the id or key of another `add` (it would be ignored). */
export function checkDuplicateAdd(
	others: readonly { kind: string; id?: string; key?: string }[],
	added: { kind: string; id?: string; key?: string },
	warn: Warn
): void {
	if (added.kind !== 'add') return;
	const name = added.id ?? added.key;
	if (others.some((o) => o.kind === 'add' && (o.id ?? o.key) === name)) {
		warn('duplicate-override', `another added item already uses ${name}`);
	}
}

export function entryOf(game: Game, entryId: string): DayEntry {
	return (
		game.today.entries.find((e) => e.entryId === entryId) ??
		refuse('unknown-entry', `no entry ${entryId} in today's log`)
	);
}

export function entryOfKind<K extends DayEntry['kind']>(
	game: Game,
	entryId: string,
	kind: K
): Extract<DayEntry, { kind: K }> {
	const entry = entryOf(game, entryId);
	if (entry.kind !== kind) refuse('wrong-entry-kind', `entry ${entryId} is not a ${kind}`);
	return entry as Extract<DayEntry, { kind: K }>;
}

export function guessesOf(
	game: Game,
	ctx: EngineContext,
	guesses: readonly CharacterGuess[] | undefined
): CharacterGuess[] {
	return (guesses ?? []).map((g) => ({
		seatId: seatOf(game, g.seatId).seatId,
		characterId: characterOf(ctx, g.characterId).id
	}));
}

/**
 * Warns when a note holds more guesses than its character may make (`guessLimit`, the
 * Juggler's 5: https://wiki.bloodontheclocktower.com/Juggler). A warning: the Storyteller
 * decides.
 */
export function checkGuessLimit(
	game: Game,
	ctx: EngineContext,
	characterId: CharacterId,
	count: number,
	warn: Warn
): void {
	const limit = guessLimit(game, characterId, ctx.characters);
	if (limit !== undefined && count > limit) {
		warn('too-many-guesses', `the ${characterOf(ctx, characterId).name} guesses at most ${limit}`);
	}
}

/** The reminder token a character places when its once-only ability is used. */
export const NO_ABILITY_LABEL = 'No Ability';

/** Whether a reminder is still in the grimoire: on a seat or beside a rule character. */
export function hasPlacedReminder(game: Game, reminderId: string): boolean {
	return (
		game.seating.some((id) => game.seats[id].reminders.some((r) => r.reminderId === reminderId)) ||
		Object.values(game.ruleReminders).some((list) => list.some((r) => r.reminderId === reminderId))
	);
}

/** The Storyteller as a nominee (`NominateStoryteller`). */
export const STORYTELLER = 'storyteller';

/**
 * Checks a nomination. Each player may nominate once per day and be nominated once per
 * day, and dead players may not nominate (https://wiki.bloodontheclocktower.com/Glossary,
 * "Nomination") unless their character says they may, and how often (`nominationsPerDay`).
 * The once-a-day limits are lifted for a nominator whose character allows another nomination
 * after the day's first execution (`extraNominationOpen`, the Butcher).
 * These are warnings: abilities break them, and the Storyteller decides.
 */
export function checkNomination(
	game: Game,
	characters: CharacterLookup,
	nominator: string | undefined,
	nominee: string | typeof STORYTELLER,
	warn: Warn,
	ignore?: string
): void {
	const others = game.today.entries.filter(
		(e): e is Extract<DayEntry, { kind: 'nomination' | 'storyteller-nomination' }> =>
			(e.kind === 'nomination' || e.kind === 'storyteller-nomination') && e.entryId !== ignore
	);
	const twice = () => {
		const nominees = others.map((e) => (e.kind === 'nomination' ? e.nominee : STORYTELLER));
		if (rulesetOf(game.script).nominations.nominatedOnce && nominees.includes(nominee))
			warn('already-nominee', 'this player has already been nominated today');
	};
	if (nominee !== STORYTELLER && game.seats[nominee]?.notInPlay)
		warn('not-in-play', 'the nominee is not in play yet');
	const safe =
		nominee === STORYTELLER ? undefined : keptFrom(game, nominee, 'nominated', characters);
	if (safe)
		warn('kept-from-nominated', 'the nominee may not be nominated today', [safe.characterId]);
	// The Storyteller's own nomination (the Bishop) has none of a player's limits.
	if (nominator === undefined) return twice();
	if (game.seats[nominator]?.notInPlay) warn('not-in-play', 'the nominator is not in play yet');
	// A player a reminder keeps out of the day (Ultimate Werewolf's Old Hag's).
	const away = keptFrom(game, nominator, 'nominating', characters);
	if (away)
		warn('kept-from-nominating', 'the nominator may not nominate today', [away.characterId]);
	const allowed = nominationsPerDay(game, nominator, characters);
	if (allowed === 0) warn('dead-nominator', 'dead players may not nominate');
	// The Bishop: only the Storyteller nominates, not a player.
	const onlyStoryteller = storytellerNominates(game, characters);
	if (onlyStoryteller.length > 0) {
		warn('storyteller-nominates', 'only the Storyteller nominates now', onlyStoryteller);
	}
	// The Golem: once per game.
	const perGame = nominationsLeftThisGame(game, nominator, characters, ignore);
	if (perGame?.left === 0) {
		warn('nominated-this-game', 'this player may not nominate again this game', [
			perGame.characterId
		]);
	}
	// The Butcher's extra nomination after the day's first execution: no once-a-day limits.
	if (extraNominationOpen(game, nominator, characters, ignore)) return;
	if (others.filter((e) => e.nominator === nominator).length >= Math.max(allowed, 1)) {
		warn('already-nominated', 'this player has already nominated today');
	}
	twice();
}

/**
 * Before players move round the circle, each unnamed seat takes the name it shows now, its
 * seat number ("Seat 3"), so every name moves with its player and character (Trevor,
 * 2026-10-22: "all names don't stay with the seat").
 */
export function seatNumberNames(game: Game): GameEvent[] {
	return game.seating.flatMap((seatId, i): GameEvent[] =>
		game.seats[seatId].playerName === undefined
			? [{ type: 'SeatRenamed', seatId, playerName: `Seat ${i + 1}` }]
			: []
	);
}

/**
 * A living player dies. A drunk or poisoned player's ability that acts on dying gives nothing
 * (`afterDeath`), and one that keeps them alive (`aliveWhileDead`) doesn't, so the death
 * records it.
 */
export function deathEvent(
	game: Game,
	seatId: SeatId,
	cause: DeathCause | undefined,
	ctx: EngineContext
): GameEvent {
	const death: GameEvent = { type: 'DeathSet', seatId, dead: true };
	if (cause !== undefined) death.cause = cause;
	if (!abilityState(game, seatId, ctx.characters).works) death.impaired = true;
	return death;
}

/**
 * Takes off the reminders that last until a player of their character dies (`reminderEnds`
 * `owner-dies`, the Philosopher's Drunk), now that `seatId` has died.
 */
export function endingOnDeath(game: Game, seatId: SeatId, ctx: EngineContext): GameEvent[] {
	return remindersEndingOnDeath(game, seatId, ctx.characters).map((reminderId): GameEvent => ({
		type: 'ReminderRemoved',
		reminderId
	}));
}
