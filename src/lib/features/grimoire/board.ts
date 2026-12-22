/**
 * Board helpers that are UI only: which characters the pickers offer and the text shown
 * for engine warnings. Rules stay in `#lib/core`; where seats sit is `#lib/ui/seating`.
 */
import {
	typeText,
	eliminatedLabel,
	nightKillerLabel
} from '#lib/features/reference/game-words.svelte.ts';
import { ruleCharacterIds, typeJoins } from '#lib/core/model/selectors.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { PastPicks } from '#lib/core/model/picks.ts';
import {
	findEdition,
	type Alignment,
	type Character,
	type CharacterId,
	type CharacterType,
	type Script
} from '#lib/core/data/index.ts';
import type { EngineWarning } from '#lib/core/engine/index.ts';
import { slot } from '#lib/features/characters/slots.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';
import { borrowedCopyHolder } from '#lib/core/rules/abilities/borrowed-abilities.ts';
import { gainedSetupAbilities } from '#lib/core/rules/abilities/gained-abilities.ts';
import {
	reminderTargetMisses,
	targetRule,
	type TargetMiss
} from '#lib/core/rules/reminders/reminder-targets.ts';
import { type DeathCauseFlag } from '#lib/core/rules/abilities/death-causes.ts';
import type { RegistersAs } from '#lib/core/data/parts/death-cause.ts';
import {
	GENERAL_DEATH_CAUSES,
	isOnScript,
	scriptCharacterIds,
	trueCharacter,
	type CharacterLookup,
	type DeathCause,
	type Game,
	type Reminder,
	type Seat,
	type SeatId
} from '#lib/core/model/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { isRuleType, joinsGame, outsideTheBag, typeOrder } from '#lib/core/data/ruleset/ports.ts';

/**
 * The types offered for a seat, in script-sheet order: every type a player can have, the
 * game's own first (no rule type: a Fabled or Loric is nobody's character).
 */
export function seatTypes(script: Script | undefined): CharacterType[] {
	const ruleset = rulesetOf(script);
	return typeOrder(ruleset).filter((type) => !isRuleType(ruleset, type));
}

export interface CharacterGroup {
	type: CharacterType;
	characters: Character[];
}

/**
 * Characters for a picker, grouped by type. With `all` false only the script's characters
 * are offered, plus every Traveller (Travellers can join any game). Each group keeps
 * script order, then name order for characters off the script.
 */
export function pickerGroups(
	characters: CharacterLookup,
	script: Script,
	types: readonly CharacterType[],
	all: boolean
): CharacterGroup[] {
	const order = new Map(scriptCharacterIds(script).map((id, i) => [id, i]));
	const rank = (c: Character) => order.get(c.id) ?? Number.MAX_SAFE_INTEGER;
	const ruleset = rulesetOf(script);
	const pool = [...characters.values()].filter(
		(c) => all || order.has(c.id) || outsideTheBag(ruleset, c.type)
	);
	return types
		.map((type) => ({
			type,
			characters: pool
				.filter((c) => c.type === type)
				.sort((x, y) => rank(x) - rank(y) || x.name.localeCompare(y.name))
		}))
		.filter((group) => group.characters.length > 0);
}

/**
 * The Travellers a script recommends: those on the script itself, and for an official
 * edition the edition's own Travellers (https://wiki.bloodontheclocktower.com/Travellers).
 */
export function recommendedTravellers(script: Script, characters: CharacterLookup): CharacterId[] {
	const joins = (type: string | undefined) => joinsGame(rulesetOf(script), type);
	const out = scriptCharacterIds(script).filter((id) => joins(characters.get(id)?.type));
	const edition = findEdition(script.meta?.name ?? '')?.id;
	if (edition) {
		for (const c of characters.values()) {
			if (joins(c.type) && c.edition === edition && !out.includes(c.id)) out.push(c.id);
		}
	}
	return out;
}

/**
 * The orphan warning: a seat whose character token is not on the game's script (Travellers
 * never are, so they are not orphans), nor put in play by a special rule (`allowed`: +1,
 * Infinite Possibilities; Trevor, 2026-10-23).
 */
export function isOrphan(
	seat: Seat,
	script: Script,
	characters: CharacterLookup,
	allowed: ReadonlySet<CharacterId> = new Set()
): boolean {
	if (seat.characterId === undefined) return false;
	const character = characters.get(seat.characterId);
	if (!character) return true;
	return (
		!joinsGame(rulesetOf(script), character.type) &&
		!isOnScript(script, seat.characterId) &&
		!allowed.has(seat.characterId)
	);
}

/**
 * Something wrong with a seat that the Storyteller should look at, shown by the warning mark at
 * the top middle of the seat and said in words when it is tapped (Trevor, 2026-11-15: "a generic
 * error toggle ... allows it to grow to include other potential issues"). A new kind goes here,
 * in `seatIssues`, and in SeatIssuesSheet.
 */
export type SeatIssue = { kind: 'off-script'; characterId: CharacterId };

/** The seat's issues, in the order the sheet lists them; none for a seat that is fine. */
export function seatIssues(
	seat: Seat,
	script: Script,
	characters: CharacterLookup,
	allowed: ReadonlySet<CharacterId> = new Set()
): SeatIssue[] {
	const issues: SeatIssue[] = [];
	if (seat.characterId !== undefined && isOrphan(seat, script, characters, allowed))
		issues.push({ kind: 'off-script', characterId: seat.characterId });
	return issues;
}

/**
 * A death cause that is a character's ability (the Slayer, the Witch), or undefined for the
 * causes with their own words. Screens show that character as a badge (CauseName).
 */
export function causeCharacter(cause: DeathCause | undefined): CharacterId | undefined {
	return cause === undefined || (GENERAL_DEATH_CAUSES as readonly string[]).includes(cause)
		? undefined
		: cause;
}

/**
 * A cause's words. Travellers are exiled rather than executed. A character's ability is
 * its plain name, for accessible names; screens use CauseName, which shows its badge.
 */
export function causeLabel(
	cause: DeathCause | undefined,
	characters: CharacterLookup,
	traveller = false
): string {
	switch (cause) {
		case undefined:
			return 'None';
		case 'execution':
			return traveller ? 'Exiled' : eliminatedLabel();
		case 'exile':
			return 'Exiled';
		case 'demon':
			// The game's own word: "The Werewolf" in Werewolf (Trevor, 2026-12-17).
			return `The ${nightKillerLabel()}`;
		case 'other':
			return 'Something else';
		default:
			// eslint-disable-next-line grim/names-as-badges -- plain, for accessible names (above)
			return characters.get(cause)?.name ?? cause;
	}
}

/** The note for a `registers` death cause, by what the rule needs the player to register as. */
const REGISTERS_TEXT: Record<RegistersAs, [when: string, what: string]> = {
	demon: ['Only if', '{demon_one}'],
	'not-demon': ['Unless', '{demon_one}'],
	good: ['Only if', 'good'],
	townsfolk: ['Only if', '{townsfolk_one}']
};

/**
 * Why a death cause is offered with a caution, for the overlay behind its marker. Uses
 * player names (or "Seat N"), and the character (`by`) to show as a badge after the text;
 * the rule itself is core's.
 */
export function causeFlagText(
	flag: DeathCauseFlag,
	game: Game,
	characters: CharacterLookup,
	victim: string
): { text: string; by?: CharacterId } {
	const name = (seatId: SeatId) =>
		game.seats[seatId]?.playerName ?? `Seat ${game.seating.indexOf(seatId) + 1}`;
	switch (flag.code) {
		case 'registers': {
			// "Only if Ana registers as Demon ([Recluse])": the character shows as a badge
			// (Trevor, 2026-11-02). Whether the player truly is what the rule needs (`unless`)
			// doesn't change the condition: the death stands only if they register as it.
			const [when, what] = REGISTERS_TEXT[flag.as];
			return {
				text: `${when} ${victim} registers as ${typeText(what)}`,
				by: flag.source.characterId
			};
		}
		case 'impaired':
			return {
				text: `${flag.seatIds.map(name).join(', ')} ${flag.seatIds.length === 1 ? 'is' : 'are'} drunk, poisoned or without an ability now.`
			};
		case 'unknown':
			return { text: `${victim}'s alignment or character is not set, so this can't be checked.` };
		case 'protected-by-day':
			return { text: `${victim} can't die during the day`, by: flag.source.characterId };
		case 'protected':
			return { text: `${victim} is protected from dying now`, by: flag.source.characterId };
	}
}

/** What a toast says for a warning the Storyteller went ahead with. */
export function warningText(warning: EngineWarning): string | undefined {
	switch (warning.code) {
		// "reminder-fixed" and "reminder-not-from-rule-character" were asked about before the
		// move (ReminderMoveConfirm); ticking Dawn
		// starts the new day by itself, logged or not ("empty-day").
		case 'no-change':
		case 'reminder-fixed':
		case 'reminder-not-from-rule-character':
		case 'empty-day':
			return undefined;
		case 'not-on-script':
			return 'That character is not on the script.';
		case 'already-in-play':
			return 'That character is already on another seat.';
		case 'kept-alignment':
			return 'The seat kept its alignment. Change it in the seat sheet if needed.';
		case 'seat-has-character':
			return 'The removed seat had a character.';
		case 'ghost-vote-while-alive':
			return 'That player is alive.';
		// Nominations (https://wiki.bloodontheclocktower.com/Glossary, "Nomination").
		case 'already-nominated':
			return 'That player has already nominated today.';
		case 'already-nominee':
			return 'That player has already been nominated today.';
		// https://wiki.bloodontheclocktower.com/Bishop and /Golem (`nominating`).
		case 'storyteller-nominates':
			return 'Only the Storyteller may nominate now.';
		case 'nominated-this-game': {
			// The character as a badge (Trevor, 2026-11-02: "that player {Golem}").
			const id = warning.characters?.[0];
			return id
				? `That player (${slot(id)}) may not nominate again this game.`
				: 'That player may not nominate again this game.';
		}
		// A reminder keeps them out of the day (`keepsFrom`).
		case 'kept-from-nominating':
			return 'That player may not nominate today.';
		case 'kept-from-nominated':
			return 'That player may not be nominated today.';
		case 'dead-nominator':
			return 'Dead players may not nominate.';
		case 'not-in-play':
			return 'That player is not in play yet.';
		default:
			return warning.message;
	}
}

/**
 * The alignment of the player whose character a reminder belongs to (Trevor, 2026-10-16):
 * its icon is drawn in that colour, so a turned-evil good player's reminders are red. The
 * seat with that token, else the seat that really is that character (the Drunk); unknown
 * when nobody holds it, and the icon then follows the character type. A token that is one
 * seat's copy of a character in play twice (`ownerSeatId`) takes that seat's colour (Trevor,
 * 2026-10-19: a good and an evil Imp each have their own colour of tokens).
 */
export function placingAlignment(
	game: Game,
	of: CharacterId | Pick<Reminder, 'characterId' | 'ownerSeatId'>,
	characters: CharacterLookup
): Alignment | undefined {
	const characterId = typeof of === 'string' ? of : of.characterId;
	const owner = typeof of === 'string' ? undefined : of.ownerSeatId;
	if (owner !== undefined && Object.hasOwn(game.seats, owner)) return game.seats[owner].alignment;
	const holder =
		game.seating.find((s) => game.seats[s].characterId === characterId) ??
		game.seating.find((s) => trueCharacter(game, s, characters) === characterId);
	return holder ? game.seats[holder].alignment : undefined;
}

/**
 * How a reminder is drawn for whose it is: `placingAlignment`'s colour, and, for a copy of a
 * player who has its character's ability besides their own, that player's character
 * (`borrowedCopyHolder`, M68), whose icon goes in the token's corner.
 */
export function reminderPlacing(
	game: Game,
	of: Pick<Reminder, 'characterId' | 'ownerSeatId'>,
	characters: CharacterLookup
): { alignment?: Alignment; holder?: Character } {
	const alignment = placingAlignment(game, of, characters);
	const holderId = borrowedCopyHolder(game, of, characters);
	const holder = holderId === undefined ? undefined : characters.get(holderId);
	return { ...(alignment ? { alignment } : {}), ...(holder ? { holder } : {}) };
}

export interface TableCheck {
	/** Players before and after, Travellers not counted. */
	players: { before: number; after: number };
	/** What no longer matches the setup sheet after the change; empty when it all fits. */
	problems: string[];
	/** The table already did not match before the change. */
	wasOff: boolean;
}

const TABLE_WARNINGS = new Set(['count-mismatch', 'total-mismatch', 'missing-required']);

function tableProblems(
	game: Game,
	characters: CharacterLookup,
	seats: readonly { seatId: SeatId; characterId: CharacterId | undefined }[]
): { players: number; problems: string[] } {
	const inPlay: Character[] = [];
	let travellers = 0;
	for (const { characterId } of seats) {
		const character = characterId ? characters.get(characterId) : undefined;
		if (!character) continue;
		if (typeJoins(game, character.type)) travellers += 1;
		inPlay.push(character);
	}
	for (const id of ruleCharacterIds(game)) {
		const character = characters.get(id);
		if (character) inPlay.push(character);
	}
	const analysis = analyseSetup({
		ruleset: rulesetOf(game.script),
		players: seats.length,
		travellers,
		inPlay,
		// The Alchemist's Minion ability changes setup as that Minion would.
		abilities: gainedSetupAbilities(
			game,
			characters,
			seats.map((s) => s.seatId)
		),
		findById: (id) => characters.get(id),
		// Homebrew brackets name characters: "[+ Spartacus]".
		findByName: (name) =>
			[...characters.values()].find((c) => c.name.toLowerCase() === name.trim().toLowerCase())?.id
	});
	return {
		players: seats.length - travellers,
		problems: analysis.warnings.filter((w) => TABLE_WARNINGS.has(w.code)).map((w) => w.message)
	};
}

/**
 * How removing a seat or its character changes the table (Trevor, 2026-10-16): the player
 * count before and after, and whether the characters still match the setup sheet for that
 * count (core `analyseSetup`, setup modifiers such as the Baron included). Each seat counts
 * as its true character, so a Drunk counts as the Outsider. A warning, never a lock.
 */
export function tableCheck(
	game: Game,
	characters: CharacterLookup,
	change: { kind: 'remove-seat' | 'remove-character'; seatId: SeatId }
): TableCheck {
	const now = game.seating.map((seatId) => ({
		seatId,
		characterId: trueCharacter(game, seatId, characters)
	}));
	const after =
		change.kind === 'remove-seat'
			? now.filter((s) => s.seatId !== change.seatId)
			: now.map((s) => (s.seatId === change.seatId ? { ...s, characterId: undefined } : s));
	const before = tableProblems(game, characters, now);
	const next = tableProblems(game, characters, after);
	return {
		players: { before: before.players, after: next.players },
		problems: next.problems,
		wasOff: before.problems.length > 0
	};
}

/** Why a seat doesn't fit a reminder, in words (codes from reminder-targets.ts). */
const MISS_WORDS: Record<Exclude<TargetMiss, 'jinx' | 'jinx-choice' | 'jinx-redirect'>, string> = {
	global: 'it marks the game, not a player',
	'not-self': "it goes on its character's own player",
	self: "it never goes on its character's own player",
	type: 'the character type is not one it goes on',
	alignment: 'the alignment is not one it goes on',
	character: 'the character is not one it goes on',
	life: 'it goes on a player who is alive or dead, not this one',
	neighbour: 'this player is not a neighbour it can go on',
	'with-label': 'it needs another reminder on the same player',
	'not-with-label': 'another reminder on this player rules it out',
	'max-placed': 'it is already on as many players as it can be at once',
	'last-night': 'the ability says different to last night',
	'previous-pick': 'the ability says different from the previous pick',
	'earlier-pick': 'this player was picked before, and the ability never picks one twice'
};

/** A miss by an Interaction Override, in the game's own word for one (a jinx in Clocktower). */
function missWords(miss: TargetMiss): string {
	if (miss === 'jinx') return t('day.miss.override');
	if (miss === 'jinx-choice') return t('day.miss.overrideChoice');
	if (miss === 'jinx-redirect') return t('day.miss.overrideRedirect');
	return MISS_WORDS[miss];
}

/** Checks that need to know who the player is. */
const NEEDS_CHARACTER: readonly TargetMiss[] = [
	'type',
	'alignment',
	'character',
	'jinx',
	'jinx-choice',
	'jinx-redirect'
];

/**
 * Why a seat doesn't fit a reminder. A seat with no character yet is not judged on its
 * type, alignment or character: the Storyteller may still be setting up.
 */
export function seatMisses(
	game: Game,
	reminder: Reminder,
	seatId: SeatId,
	characters: CharacterLookup,
	past?: PastPicks
): TargetMiss[] {
	const misses = reminderTargetMisses(game, reminder, seatId, characters, past);
	return game.seats[seatId]?.characterId === undefined
		? misses.filter((m) => !NEEDS_CHARACTER.includes(m))
		: misses;
}

/**
 * The seats a reminder doesn't fit, faded on the board while it is dragged and in the "Put …
 * on" lists (Trevor, 2026-10-16 and 2026-10-27: "only show valid picks"). Still choosable.
 */
export function seatMisfits(
	game: Game,
	reminder: Reminder,
	characters: CharacterLookup,
	past?: PastPicks
): Set<SeatId> {
	return new Set(
		game.seating.filter((id) => seatMisses(game, reminder, id, characters, past).length > 0)
	);
}

/**
 * What the board says when a reminder goes on a seat that doesn't fit it (Trevor,
 * 2026-10-16): the reasons, then the token's own one-line summary. Undefined when it fits or
 * has no curated rule (homebrew). Warns only; the reminder is still placed.
 */
export function reminderFitWarning(
	game: Game,
	reminder: Reminder,
	seatId: SeatId,
	characters: CharacterLookup,
	past?: PastPicks
): string | undefined {
	const misses = seatMisses(game, reminder, seatId, characters, past);
	if (misses.length === 0) return undefined;
	const why = misses.map(missWords).join('; ');
	const note = targetRule(game, reminder, characters)?.note;
	return `Not a usual place for it: ${why}.${note ? ` ${note}` : ''}`;
}

/** The board asks for a seat (`BankAsk`): what is picked so far, and what a tap does. */
export interface SeatPick {
	picked: readonly SeatId[];
	/** Seats that glow meanwhile (today's nominees, for an execution). */
	glow?: readonly SeatId[];
	onPick: (seatId: SeatId) => void;
}
