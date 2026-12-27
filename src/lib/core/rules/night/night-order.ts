/**
 * Night order: the steps the Storyteller runs on the first night or on other nights, for
 * the characters in play.
 *
 * - Order comes from TPI's `nightsheet.json` (the official night sheet; ability text still
 *   wins over the sheet: https://wiki.bloodontheclocktower.com/Abilities).
 * - Dusk starts every night and Dawn ends it; a few characters act after Dawn because their
 *   step is an announcement (Leviathan, Vizier).
 *   https://wiki.bloodontheclocktower.com/Glossary ("Dusk", "Dawn")
 * - Minion info and Demon info happen on the first night only, and only with 7 or more
 *   players (Glossary, "Minion Info", "Demon Info"; Teensyville below 7), unless the
 *   Toymaker is in play (https://wiki.bloodontheclocktower.com/Toymaker).
 * - A script's `_meta.firstNight` / `_meta.otherNight` replaces the order (TPI
 *   `script-schema.json`); characters it leaves out keep their standard place.
 * - A character the sheet doesn't list goes where its own `nightOrder` rule says, right after
 *   another step (M59; every official character has one too, written from the sheet).
 * - Homebrew characters with no place on the sheet are placed by their ability text, beside
 *   the official characters most like them (`core/night-placement`, L74), with the reason as
 *   a note to check; without the official characters to compare, just before Dawn. A numeric
 *   `firstNight` / `otherNight` only says that they wake: TPI publishes no numbers for
 *   official characters to match it against.
 */
import type { SetupAlignmentTask } from '#lib/core/rules/setup/setup-alignment.ts';
import {
	NIGHT_MARKERS,
	type Character,
	type CharacterId,
	type NightMarker,
	type NightSheet
} from '#lib/core/data/types.ts';
import { rulesOfCharacter } from '#lib/core/data/rules-of.ts';
import type { InfoTokenCharacterRules } from '#lib/core/data/parts/info-token-characters.ts';
import type { NightPlace } from '#lib/core/data/parts/night-order.ts';
import {
	BANDS,
	MARKERS,
	placementReason,
	type Band,
	recommendPlacement,
	textSignature,
	type Night as SheetNight
} from '#lib/core/night-placement/index.ts';
import type { AbilityState } from '#lib/core/rules/abilities/ability.ts';
import type { GainedAbility } from '#lib/core/rules/abilities/gained-abilities.ts';
import type { HeldAbility } from '#lib/core/model/types.ts';
import type { Night, NightStepOverride } from '#lib/core/model/overrides.ts';
import type { NightStepInfo } from '#lib/core/rules/night/info/steps.ts';
import type { JinxChoiceStep } from '#lib/core/rules/jinxes/jinx-choices.ts';
import {
	EVIL_INFO_MIN_PLAYERS,
	evilTeamInfoRemovedBy,
	hasEvilTeamInfo
} from '#lib/core/rules/setup/teensyville.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { teamInfoFrom, teamLearnsItself } from '#lib/core/data/ruleset/ports.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import {
	MAIN_TEAM_INFO,
	teamInfoStep,
	teamInfoSteps,
	teamInfoWords,
	type TeamInfoStep
} from './team-info.ts';

export interface NightOrderInput {
	night: Night;
	sheet: NightSheet;
	/** Characters in play (dealt, Travellers, Fabled, Loric), official or homebrew. */
	inPlay: readonly Character[];
	/** Players who are not Travellers; decides the 7+ player rule. */
	players: number;
	/** The script's own order for this night (`_meta.firstNight` or `_meta.otherNight`). */
	customOrder?: readonly string[];
	/** The Storyteller's changes to this night's steps (see `NightStepOverride`). */
	overrides?: readonly NightStepOverride[];
	/** The official characters by id, to place a homebrew one beside those most like it. */
	official?: ReadonlyMap<CharacterId, Character>;
	/**
	 * The game's own characters, in play or not: a step placed after one that isn't in play goes
	 * where that one's would be.
	 */
	gameCharacters?: readonly Character[];
	/**
	 * Every character on the sheet at once (the Reference), not a game: no character's rules
	 * leave a step out (Tor's missing evil info).
	 */
	wholeSheet?: true;
	/**
	 * Characters in play whose notes on the evil info steps are left out
	 * (`evilInfoNotesLeftOut`): their players all have no ability (the Magician while the Vizier
	 * is in play, https://wiki.bloodontheclocktower.com/Magician#Related_Jinxes), or get no
	 * bluffs by a jinx (the Alchemist-Summoner).
	 */
	noAbility?: readonly CharacterId[];
	/**
	 * The game being played, when no team learns its own players at the start (its alignments'
	 * `informed`): no Minion info or Demon info, whatever the player count.
	 */
	noTeamInfo?: { game: string };
	/**
	 * The fewest players at which the evil team learns each other (`teamInfoFrom`); Blood on the
	 * Clocktower's 7 when not given.
	 */
	teamInfoFrom?: number;
	/**
	 * The game's first-night team info steps (`teamInfoSteps`); Clocktower's Minion info and Demon
	 * info when not given.
	 */
	teamInfo?: readonly TeamInfoStep[];
}

/** Why a step is where it is. */
/** `night-sheet`: TPI's sheet, or the character's own `nightOrder` place (M59). */
export type Placement = 'night-sheet' | 'custom-order' | 'unplaced' | 'marker';

export interface NightStep {
	id: CharacterId | NightMarker | string;
	/** `custom` for a step the Storyteller added. */
	kind: 'marker' | 'character' | 'custom';
	/** For character steps, and custom steps about a character. */
	character?: Character;
	/** For custom steps: the Storyteller's heading; for a game's own team info step, its name. */
	title?: string;
	/** On a team info step: the alignment whose players learn each other (`team-info.ts`). */
	team?: string;
	/** Set when a Storyteller override changed or added this step. */
	overridden?: 'edited' | 'moved' | 'added';
	/** What to do: the character's night reminder, or our text for a marker step. */
	reminder?: string;
	/** True for steps after Dawn (public announcements such as the Leviathan's). */
	afterDawn: boolean;
	placement: Placement;
	/** Short notes in our words: why it is here, and rules to remember for this step. */
	notes: string[];
	/**
	 * Answers or info pickers worked out from the game (`withNightInfo` in night-info.ts).
	 * `nightOrder` never sets it: it has no game state.
	 */
	info?: NightStepInfo;
	/**
	 * The waking players whose ability does not work (drunk, poisoned, no ability), set by
	 * `withNightInfo`; for a Minion the Preacher chose, it says not to wake them for it.
	 */
	impaired?: AbilityState[];
	/** Set on a step added for a gained ability (the Pixie's), by `withGainedSteps`. */
	gained?: GainedAbility;
	/** Set on a step for an ability the Storyteller holds, by `withStorytellerSteps`. */
	storytellerAbility?: HeldAbility;
	/**
	 * On the step for Travellers with no alignment yet (`withTravellerAlignmentStep`) or not
	 * in play (`withTravellerJoinsStep`): their seats.
	 */
	travellers?: string[];
	/**
	 * On the first night's step right after Dusk, when a setup change makes players start with
	 * the other alignment (the Bounty Hunter's evil Townsfolk): who fits and who is still to
	 * pick (`withSetupAlignmentStep`).
	 */
	setupAlignments?: SetupAlignmentTask[];
	/**
	 * On a step that wakes a player whose character changed since dawn: the seat and its new
	 * character (`withCharacterChangeSteps`).
	 */
	changed?: { seatId: string; characterId: CharacterId };
	/**
	 * The step's own info token fills, which win over its character's (`stepInfoCards`): a
	 * player woken to learn a new character is shown that character with "You are".
	 */
	infoTokenCharacters?: InfoTokenCharacterRules;
	/**
	 * On a step for a jinx's night choice (`withJinxChoiceSteps`): who chooses, for which
	 * partners, and whom they may choose.
	 */
	jinxChoice?: JinxChoiceStep;
	/**
	 * On a second wake for a player whose ability works twice tonight: the seat and the
	 * character whose token makes it so (`withActsTwiceSteps` in `acts-twice.ts`).
	 */
	again?: { seatId: string; characterId: CharacterId };
	/**
	 * On a step for a character no one really is, which a seat of the Storyteller's pretend evil
	 * team pretends to be (`Game.pretend`, M26): the Storyteller acts it out for the table.
	 */
	pretend?: true;
	/**
	 * On a step added only so a player receives last night's information, under a rule that
	 * delays it (One Day More's Signal Failure, `withHeldInfoSteps`): nothing new is worked out.
	 */
	heldInfo?: true;
	/**
	 * On one copy of a character more than one seat holds: that seat, which wakes on its own
	 * step (`withCopySteps` in `copy-steps.ts`).
	 */
	copy?: { seatId: string };
}

export interface OmittedStep {
	id: CharacterId | NightMarker | string;
	reason: string;
}

export interface NightOrder {
	night: Night;
	steps: NightStep[];
	/** Steps that would be on the sheet but are left out tonight, with the reason. */
	omitted: OmittedStep[];
}

/** Our own text for the night markers. */
export const MARKER_TEXT: Record<NightMarker, { name: string; first: string; other: string }> = {
	dusk: {
		name: 'Dusk',
		first: 'Everyone closes their eyes. Night begins.',
		other: 'Everyone closes their eyes. Night begins.'
	},
	// Clocktower's team info steps' own words (team-info.ts).
	minioninfo: ownTeamText('minioninfo'),
	demoninfo: ownTeamText('demoninfo'),
	dawn: {
		name: 'Dawn',
		first: 'Night ends. Wake everyone for the first day.',
		other: 'Night ends. Wake everyone and announce who died.'
	}
};

function ownTeamText(id: string): { name: string; first: string; other: string } {
	const step = teamInfoStep(MAIN_TEAM_INFO, id);
	return { name: step?.name ?? id, first: step?.first ?? '', other: step?.other ?? '' };
}

const MARKER_IDS: readonly string[] = NIGHT_MARKERS;
export function isNightMarker(id: string): id is NightMarker {
	return MARKER_IDS.includes(id);
}

function reminderFor(character: Character, night: Night): string | undefined {
	return night === 'first' ? character.firstNightReminder : character.otherNightReminder;
}

function numberFor(character: Character, night: Night): number | undefined {
	return night === 'first' ? character.firstNight : character.otherNight;
}

/** What a character's place in the night is read from. */
export type PlacedCharacter = Pick<Character, 'id' | 'rules'>;

/**
 * TPI's sheet for one night with each character it doesn't list placed by its own `nightOrder`
 * (M59): right after the step it names, following chains through characters that aren't in
 * play; else, when that step is unknown, at the end of its stage of the night. `known` is every
 * character that may be named. One with neither is left off. Several placed after the same
 * step keep the order they come in, those that others follow last.
 */
export function sheetWithOwnPlaces(
	list: readonly string[],
	night: Night,
	known: Iterable<PlacedCharacter>
): string[] {
	const out = [...list];
	const listed = new Set(list);
	const stages = new Map<string, string>();
	let waiting = [...known].flatMap((c) => {
		const place = rulesOfCharacter(c)?.nightOrder?.[night];
		if (place?.stage) stages.set(c.id, place.stage);
		if (listed.has(c.id) || !place) return [];
		listed.add(c.id);
		return [{ id: c.id, ...place }];
	});
	/** Every character that follows `id`, directly or through others, in order. */
	const followers = (id: string, seen: Set<string>): string[] => {
		const lines = waiting
			.filter((w) => w.after === id && !seen.has(w.id))
			.map((w) => [w.id, ...followers(w.id, new Set(seen).add(w.id))]);
		// One with nothing after it stays right behind the step it names, before the one that
		// carries the rest of the night.
		return lines.sort((x, y) => x.length - y.length).flat();
	};
	const insert = (at: number, ids: readonly string[]) => {
		out.splice(at, 0, ...ids);
		waiting = waiting.filter((w) => !ids.includes(w.id));
	};
	for (const id of list) insert(out.indexOf(id) + 1, followers(id, new Set(list)));
	for (;;) {
		// Nothing more places by its neighbour: the first one with a stage goes at its end, one
		// not waiting on another still to be placed first (Ultimate Werewolf's Sorceress after
		// its Seer, both custom).
		const pending = (w: (typeof waiting)[number]) =>
			w.after !== undefined && waiting.some((o) => o.id === w.after);
		const next =
			waiting.find((w) => w.stage !== undefined && !pending(w)) ??
			waiting.find((w) => w.stage !== undefined);
		if (!next) break;
		const bands = BANDS[night === 'first' ? 'firstNight' : 'otherNight'];
		const rank = bands.indexOf(next.stage!);
		const later = out.findIndex((id) => {
			const stage = MARKERS.includes(id) ? id : stages.get(id);
			return stage !== undefined && bands.indexOf(stage) > rank;
		});
		insert(later < 0 ? out.length : later, [next.id, ...followers(next.id, new Set([next.id]))]);
	}
	return out;
}

/** One part of a night's order for picking a place in it: a marker step, or a stage's steps. */
export type NightStagePart =
	{ kind: 'marker'; id: NightMarker } | { kind: 'stage'; stage: Band; steps: CharacterId[] };

/**
 * A night's order by stage (`night-placement/bands.ts`), for the Character builder's "Wakes
 * in" (M59): TPI's sheet with each character under the stage its own `nightOrder` gives it, and
 * the marker steps where they fall. Every stage of the night is listed, even an empty one.
 */
export function nightStages(
	list: readonly string[],
	night: Night,
	known: Iterable<Character>
): NightStagePart[] {
	const stageOf = new Map<string, string>();
	for (const c of known) {
		const stage = rulesOfCharacter(c)?.nightOrder?.[night]?.stage;
		if (stage) stageOf.set(c.id, stage);
	}
	const parts: NightStagePart[] = BANDS[night === 'first' ? 'firstNight' : 'otherNight'].map(
		(id) =>
			MARKERS.includes(id)
				? { kind: 'marker', id: id as NightMarker }
				: { kind: 'stage', stage: id as Band, steps: [] }
	);
	for (const id of list) {
		const part = parts.find((p) => p.kind === 'stage' && p.stage === stageOf.get(id));
		if (part?.kind === 'stage') part.steps.push(id as CharacterId);
	}
	return parts;
}

/**
 * Where a custom character with no night position of its own would wake on `night`, from its
 * ability (`night-placement`): its stage, and the sheet step it goes right after.
 */
export function suggestedNightPlace(
	character: Character,
	night: Night,
	sheet: NightSheet,
	official: ReadonlyMap<CharacterId, Character>
): NightPlace | undefined {
	const placed = placeByAbility(
		{ night, sheet, inPlay: [character], players: 0, official },
		character
	);
	if (!placed) return undefined;
	const list = night === 'first' ? sheet.firstNight : sheet.otherNight;
	const after = list[placed.index - 1];
	return { stage: placed.band, ...(after ? { after } : {}) };
}

/** A position for every step on TPI's sheet: its index, with Dusk always first. */
function sheetPositions(list: readonly string[]): Map<string, number> {
	return new Map(list.map((id, i) => [id, id === 'dusk' ? -Infinity : i]));
}

interface Candidate {
	id: string;
	character?: Character;
	pos: number;
	/** Tie-break: sheet entries before unplaced, then Dawn. */
	rank: number;
	seq: number;
	placement: Placement;
	notes: string[];
}

/** Each official character's signature from its ability text, by night (they never change). */
const signatures = new Map<string, Set<string>>();
function signatureOf(character: Character, night: SheetNight): Set<string> {
	const key = `${night}:${character.id}:${character.ability}`;
	let signature = signatures.get(key);
	if (!signature)
		signatures.set(key, (signature = textSignature(character.ability, character.type, night)));
	return signature;
}

/**
 * Where a homebrew character goes on TPI's sheet, from its ability text: the index of the
 * sheet step it goes in front of, and why. Undefined without the official characters.
 */
function placeByAbility(
	input: NightOrderInput,
	character: Character
): { index: number; reason: string; band: Band } | undefined {
	const { official } = input;
	if (!official) return undefined;
	const night: SheetNight = input.night === 'first' ? 'firstNight' : 'otherNight';
	const sheet = input.sheet[night];
	const known = (id: string) => {
		const other = official.get(id);
		return other ? signatureOf(other, night) : undefined;
	};
	const placed = recommendPlacement(
		textSignature(character.ability, character.type, night),
		night,
		sheet,
		known
	);
	if (!placed) return undefined;
	const reason = placementReason(placed, (id) => official.get(id)?.name ?? id);
	return { index: placed.index, reason, band: placed.band };
}

/** The standard order (no custom `_meta` order) for the given steps. */
function standardOrder(input: NightOrderInput, wanted: readonly Character[], markers: string[]) {
	const { night, sheet } = input;
	const list = night === 'first' ? sheet.firstNight : sheet.otherNight;
	const known = [...(input.official?.values() ?? []), ...wanted, ...(input.gameCharacters ?? [])];
	const positions = sheetPositions(sheetWithOwnPlaces(list, night, known));
	const dawnPos = positions.get('dawn') ?? Infinity;
	// A game's own team info step, which TPI's sheet doesn't list, goes where Minion info does.
	const teamPos = positions.get('minioninfo') ?? -Infinity;
	const candidates: Candidate[] = [];
	let seq = 0;
	for (const marker of markers) {
		candidates.push({
			id: marker,
			pos:
				positions.get(marker) ??
				(marker === 'dusk' ? -Infinity : marker === 'dawn' ? dawnPos : teamPos),
			rank: marker === 'dawn' ? 2 : 0,
			seq: seq++,
			placement: 'marker',
			notes: []
		});
	}
	for (const character of wanted) {
		const ownNumber = numberFor(character, night);
		const sheetPos = positions.get(character.id);
		if (sheetPos !== undefined) {
			candidates.push({
				id: character.id,
				character,
				pos: sheetPos,
				rank: 0,
				seq: seq++,
				placement: 'night-sheet',
				notes: []
			});
		} else {
			const placed = placeByAbility(input, character);
			const where = placed
				? `${placed.reason}.`
				: ownNumber === undefined
					? 'Has no place on the night sheet; placed just before Dawn.'
					: 'Placed just before Dawn.';
			const number =
				ownNumber === undefined
					? ''
					: `Has night number ${ownNumber}, which cannot be matched to the official night sheet. `;
			candidates.push({
				id: character.id,
				character,
				// Between the sheet step before it and the one it goes in front of.
				pos: placed ? placed.index - 0.5 : dawnPos,
				rank: 1,
				seq: seq++,
				placement: 'unplaced',
				notes: [`${number}${where} Check the order.`]
			});
		}
	}
	candidates.sort((a, b) => a.pos - b.pos || a.rank - b.rank || a.seq - b.seq);
	return candidates;
}

/** Characters that act tonight: those with night text, or a night number, for this night. */
export function actsTonight(character: Character, night: Night): boolean {
	return reminderFor(character, night) !== undefined || numberFor(character, night) !== undefined;
}

/** The night order's team info inputs, all from the game played. */
export type TeamInfoInput = Pick<NightOrderInput, 'noTeamInfo' | 'teamInfoFrom' | 'teamInfo'>;

/**
 * `noTeamInfo` for a game: set when none of its alignments learns its own players at the start
 * (`informed`), so the first night has no Minion or Demon info. Otherwise the fewest players at
 * which they do (`teamInfoFrom`). `bluffs`: the Demon's, when a mode or rule sets its own number.
 */
export function teamInfoOf(ruleset: Ruleset, bluffs?: number): TeamInfoInput {
	const teamInfo = teamInfoSteps(ruleset, bluffs);
	return teamLearnsItself(ruleset) && teamInfo.length > 0
		? { teamInfoFrom: teamInfoFrom(ruleset), teamInfo }
		: { noTeamInfo: { game: ruleset.name }, teamInfo };
}

/** `teamInfoOf` for a script's game. */
export const noTeamInfo = (
	script: Parameters<typeof rulesetOf>[0],
	bluffs?: number
): TeamInfoInput => teamInfoOf(rulesetOf(script), bluffs);

export function nightOrder(input: NightOrderInput): NightOrder {
	const { night } = input;
	const omitted: OmittedStep[] = [];
	const unique = input.inPlay.filter((c, i, all) => all.findIndex((d) => d.id === c.id) === i);
	const custom = input.customOrder?.length ? input.customOrder : undefined;
	const customIds = new Set(custom);

	const team = input.teamInfo ?? MAIN_TEAM_INFO;
	const teamIds = team.map((s) => s.id);
	const markers: string[] = ['dusk'];
	if (night === 'first') {
		const removedBy = input.wholeSheet ? undefined : evilTeamInfoRemovedBy(input.inPlay);
		const leftOut = (reason: string) => omitted.push(...teamIds.map((id) => ({ id, reason })));
		const none = `no ${teamInfoWords(team)}`;
		if (input.noTeamInfo) leftOut(`${input.noTeamInfo.game}: no team learns its own players.`);
		else if (removedBy) leftOut(`${removedBy.name}: ${none}.`);
		else if (hasEvilTeamInfo(input.players, input.inPlay, input.teamInfoFrom))
			markers.push(...teamIds);
		else {
			const from = input.teamInfoFrom ?? EVIL_INFO_MIN_PLAYERS;
			leftOut(`Fewer than ${from} players (${input.players}): ${none}.`);
		}
	}
	markers.push('dawn');

	// Characters listed in a custom order are kept even without night text: the author put them there.
	const wanted = unique.filter((c) => actsTonight(c, night) || customIds.has(c.id));
	let ordered = standardOrder(input, wanted, markers);

	if (custom) {
		const present = new Set(ordered.map((c) => c.id));
		const byId = new Map(ordered.map((c) => [c.id, c]));
		const result: Candidate[] = [];
		for (const id of custom) {
			const candidate = byId.get(id);
			if (candidate && !result.includes(candidate)) {
				result.push({
					...candidate,
					placement: candidate.placement === 'marker' ? 'marker' : 'custom-order',
					notes: []
				});
			}
		}
		// Insert everything the custom order left out after its standard predecessor, but never
		// after a step the standard order puts later: Minion info left out of an order that lists
		// an early step last still comes before the script's first step after it.
		ordered.forEach((candidate, i) => {
			if (customIds.has(candidate.id) || !present.has(candidate.id)) return;
			let at = 0;
			for (let j = i - 1; j >= 0; j--) {
				const k = result.findIndex((r) => r.id === ordered[j].id);
				if (k >= 0) {
					at = k + 1;
					break;
				}
			}
			const later = new Set(ordered.slice(i + 1).map((c) => c.id));
			const firstLater = result.findIndex((r) => later.has(r.id));
			if (firstLater >= 0 && firstLater < at) at = firstLater;
			const notes =
				candidate.placement === 'marker'
					? candidate.notes
					: [
							'Not in the script’s own night order; placed by the standard order.',
							...candidate.notes
						];
			result.splice(at, 0, { ...candidate, notes });
		});
		// Dusk first, always.
		const dusk = result.findIndex((r) => r.id === 'dusk');
		if (dusk > 0) result.unshift(...result.splice(dusk, 1));
		ordered = result;
	}

	let steps = ordered.map((candidate): NightStep => {
		const afterDawn = false;
		if (!candidate.character) {
			const marker = candidate.id;
			const own = teamInfoStep(team, marker);
			const text = own ?? (isNightMarker(marker) ? MARKER_TEXT[marker] : undefined);
			return {
				id: marker,
				kind: 'marker',
				...(own ? { title: own.name } : {}),
				...(own ? { team: own.alignment } : {}),
				reminder: text?.[night],
				afterDawn,
				placement: custom && customIds.has(marker) ? 'custom-order' : 'marker',
				notes: [
					...candidate.notes,
					...markerNotes(
						marker,
						input.inPlay.filter((c) => !input.noAbility?.includes(c.id))
					),
					...(marker === 'demoninfo' ? wakesWithNotes(undefined, input.inPlay) : [])
				]
			};
		}
		const character = candidate.character;
		const notes = [...candidate.notes, ...wakesWithNotes(character, input.inPlay)];
		const reminder = reminderFor(character, night);
		if (reminder === undefined) notes.push('No night text for this character tonight.');
		return {
			id: character.id,
			kind: 'character',
			character,
			reminder,
			afterDawn,
			placement: candidate.placement,
			notes
		};
	});
	if (input.overrides?.length) {
		steps = applyNightOverrides(steps, input.overrides, night, omitted, (id) =>
			input.inPlay.find((c) => c.id === id)
		);
	}
	const dawnIndex = steps.findIndex((s) => s.id === 'dawn');
	steps.forEach((step, i) => {
		step.afterDawn = dawnIndex >= 0 && i > dawnIndex;
		if (step.afterDawn && step.kind === 'character') {
			step.notes.push('After Dawn: announce this to everyone.');
		}
	});
	return { night, steps, omitted };
}

/** Applies the Storyteller's overrides for this night. Unknown ids are ignored. */
function applyNightOverrides(
	steps: readonly NightStep[],
	overrides: readonly NightStepOverride[],
	night: Night,
	omitted: OmittedStep[] = [],
	character: (id: CharacterId) => Character | undefined = () => undefined
): NightStep[] {
	const out = steps.map((s) => ({ ...s, notes: [...s.notes] }));
	const insertAfter = (step: NightStep, after: string | null) => {
		let at = after === null ? 0 : out.findIndex((s) => s.id === after) + 1;
		// Unknown anchor: just before Dawn, or at the end.
		if (after !== null && at === 0) {
			const dawn = out.findIndex((s) => s.id === 'dawn');
			at = dawn >= 0 ? dawn : out.length;
		}
		out.splice(at, 0, step);
	};
	for (const o of overrides) {
		if (o.night !== undefined && o.night !== night) continue;
		const index = out.findIndex((s) => s.id === o.id);
		switch (o.kind) {
			case 'hide':
				if (index >= 0) {
					out.splice(index, 1);
					omitted.push({ id: o.id, reason: 'Hidden by the Storyteller.' });
				}
				break;
			case 'edit':
				if (index >= 0) out[index] = { ...out[index], reminder: o.text, overridden: 'edited' };
				break;
			case 'move':
				if (index >= 0 && o.after !== o.id) {
					const [step] = out.splice(index, 1);
					insertAfter({ ...step, overridden: step.overridden ?? 'moved' }, o.after);
				}
				break;
			case 'add': {
				if (index >= 0) break;
				const c = o.characterId ? character(o.characterId) : undefined;
				insertAfter(
					{
						id: o.id,
						kind: 'custom',
						...(c ? { character: c } : {}),
						...(o.title ? { title: o.title } : {}),
						...(o.infoTokenCharacters ? { infoTokenCharacters: o.infoTokenCharacters } : {}),
						reminder: o.text,
						afterDawn: false,
						placement: 'custom-order',
						notes: [],
						overridden: 'added'
					},
					o.after
				);
				break;
			}
		}
	}
	return out;
}

/**
 * Rules to remember at the evil info steps, from characters in play: each one's `evilInfo`
 * note for this step, after its name (the Poppy Grower, Magician, Lunatic, Toymaker,
 * Summoner, Snitch).
 */
function markerNotes(marker: string, inPlay: readonly Character[]): string[] {
	if (marker !== 'minioninfo' && marker !== 'demoninfo') return [];
	return uniqueById(inPlay).flatMap((c) => {
		const note = rulesOfCharacter(c)?.evilInfo?.notes?.[marker];
		return note ? [`${c.name}: ${note}`] : [];
	});
}

/**
 * Who else wakes at an evil player's step (a Minion's or Demon's, or Demon info with no
 * `character`): each character in play that wakes with evil (`wakesWithEvil`: the Wraith,
 * https://wiki.bloodontheclocktower.com/Wraith), other than the step's own.
 */
function wakesWithNotes(character: Character | undefined, inPlay: readonly Character[]): string[] {
	if (character && character.type !== 'minion' && character.type !== 'demon') return [];
	return uniqueById(inPlay).flatMap((c) =>
		c.id !== character?.id && rulesOfCharacter(c)?.wakesWithEvil ? [wakesTooNote(c.name)] : []
	);
}

/** Each character once, in order. */
function uniqueById(characters: readonly Character[]): Character[] {
	return [...new Map(characters.map((c) => [c.id, c])).values()];
}

/** The note on an evil player's step that a character waking with evil wakes too. */
export const wakesTooNote = (name: string): string => `${name} wakes too.`;

/**
 * The steps TPI's night sheet places after Dawn: announcements made as the day begins (the
 * Vizier and Leviathan on the first night, the Leviathan on other nights), with any of `known`
 * whose own `nightOrder` puts it there (M59). Order as on the sheet; filter by what is in play.
 */
export function afterDawn(
	sheet: NightSheet,
	night: Night,
	known: Iterable<Character> = []
): CharacterId[] {
	const steps = sheetWithOwnPlaces(
		night === 'first' ? sheet.firstNight : sheet.otherNight,
		night,
		known
	);
	const dawn = steps.indexOf('dawn');
	return dawn < 0
		? []
		: steps.slice(dawn + 1).filter((id): id is CharacterId => !isNightMarker(id));
}

/**
 * Which day it is: the number of days started, each one at the end of a night (Trevor,
 * 2026-10-16). 0 before the first night ends.
 */
export function dayNumber(game: { pastDays: readonly unknown[] }): number {
	return game.pastDays.length;
}
