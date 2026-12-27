/**
 * What the Savant's statement templates read (`savant-templates.ts`): the game's facts, the
 * template shapes, and the helpers the templates share. `savant.ts` works them out.
 */
import type { CharacterRules } from '#lib/core/data/character-rules.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';
import type { CharacterId, CharacterType } from '#lib/core/data/types.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import { trueCharacter } from '#lib/core/model/selectors.ts';
import type { DayEntry, DayLog, Game, SeatId } from '#lib/core/model/types.ts';
import type { RegistrationWorld } from '#lib/core/rules/abilities/registration.ts';

import type { SavantGroup, SavantPart } from './savant.ts';

// ── Facts the templates read ────────────────────────────────────────────────

export const text = (t: string): SavantPart => ({ text: t });

export interface Facts {
	game: Game;
	characters: CharacterLookup;
	savant: SeatId;
	/** Seats with a character, in seating order. */
	seats: SeatId[];
	n: number;
	others: SeatId[];
	inPlay: Set<CharacterId>;
	/** Script characters a player can be (no Travellers, Fabled or Loric). */
	script: CharacterId[];
	dead: (s: SeatId) => boolean;
	/** The day log closed by the last "New day": yesterday and last night. */
	yesterday?: DayLog;
	/** The game just after each "New day", oldest first (the first is the start). */
	dawns: readonly Game[];
	/** The game at this morning's "New day", when there was one. */
	lastDawn?: Game;
	/** The night just gone was the first night. */
	firstNightJustGone: boolean;
	impaired: (s: SeatId) => boolean;
}

/** Steps round the circle between two seats, the shorter way. */
export function distance(f: Facts, a: SeatId, b: SeatId): number {
	const d = Math.abs(f.game.seating.indexOf(a) - f.game.seating.indexOf(b));
	return Math.min(d, f.game.seating.length - d);
}

/** The seats either side, alive or dead. */
export function sideBySide(f: Facts, s: SeatId): SeatId[] {
	const { seating } = f.game;
	const i = seating.indexOf(s);
	const n = seating.length;
	return [seating[(i - 1 + n) % n], seating[(i + 1) % n]].filter(
		(x, j, all) => x !== s && all.indexOf(x) === j
	);
}

// ── Templates ───────────────────────────────────────────────────────────────

/** One filled-in template: its words, and whether it holds in a world. */
export interface Instance {
	blanks: string;
	parts: SavantPart[];
	holds: (w: RegistrationWorld) => boolean;
	/** The Storyteller decides (`check`). */
	manual?: boolean;
}

export interface Template {
	id: string;
	group: SavantGroup;
	instances: (f: Facts, w0: RegistrationWorld) => Instance[];
}

/** Numbers to offer for a count: the truth and up to two either side, within the range. */
function near(truth: number, min: number, max: number): number[] {
	const out: number[] = [];
	for (let v = truth - 2; v <= truth + 2; v++) if (v >= min && v <= max) out.push(v);
	return out;
}

/** "There are N …" templates: a count in each world, offered near the default world's. */
export function count(
	id: string,
	group: SavantGroup,
	value: (f: Facts, w: RegistrationWorld) => number | undefined,
	words: (n: number) => SavantPart[],
	max: (f: Facts) => number,
	min = 0
): Template {
	return {
		id,
		group,
		instances(f, w0) {
			const truth = value(f, w0);
			if (truth === undefined) return [];
			return near(truth, Math.min(min, truth), Math.max(max(f), truth)).map((v) => ({
				blanks: String(v),
				parts: words(v),
				holds: (w) => value(f, w) === v
			}));
		}
	};
}

export const alive = (f: Facts) => f.seats.filter((s) => !f.dead(s));
export const typed = (f: Facts, w: RegistrationWorld, t: CharacterType) =>
	f.seats.filter((s) => w.type(s) === t);
export const isEvil = (w: RegistrationWorld, s: SeatId) => w.alignment(s) === 'evil';

/** The one Demon's seat, or none when there is no Demon or more than one (Legion). */
export function demonSeat(f: Facts, w: RegistrationWorld): SeatId | undefined {
	const demons = typed(f, w, 'demon');
	return demons.length === 1 ? demons[0] : undefined;
}

export const demonsOnScript = (f: Facts) =>
	f.script.filter((id) => f.characters.get(id)?.type === 'demon').length;

export function pairs<T>(list: readonly T[]): [T, T][] {
	const out: [T, T][] = [];
	for (let i = 0; i < list.length; i++)
		for (let j = i + 1; j < list.length; j++) out.push([list[i], list[j]]);
	return out;
}

/** The longest run of players of one alignment round the circle (all of them if everyone is). */
export function longestRun(f: Facts, w: RegistrationWorld, alignment: 'good' | 'evil'): number {
	const seating = f.game.seating;
	const good = seating.map((s) => w.alignment(s) === alignment);
	if (good.every(Boolean)) return seating.length;
	let best = 0;
	let run = 0;
	for (let i = 0; i < seating.length * 2; i++) {
		run = good[i % seating.length] ? run + 1 : 0;
		best = Math.max(best, run);
	}
	return best;
}

export const hasReminder = (f: Facts, s: SeatId, characterId: CharacterId, label: string) =>
	f.game.seats[s].reminders.some((r) => r.characterId === characterId && r.label === label);
export const hasLabel = (f: Facts, s: SeatId, label: string) =>
	f.game.seats[s].reminders.some((r) => r.label === label);
/** Players an ability says must bluff now, by the token that ability's rules name for it. */
export const mustBluff = (f: Facts): SeatId[] =>
	f.seats.filter((s) =>
		f.game.seats[s].reminders.some(({ characterId, label }) => {
			const rules = f.characters.get(characterId)?.rules;
			return (
				rules?.madness?.token === label ||
				(rules?.madAs?.mad === 'carrier' && rules.madAs.token === label)
			);
		})
	);
export const ownNoAbility = (f: Facts, s: SeatId) =>
	f.game.seats[s].reminders.some(
		(r) => r.label === 'No Ability' && r.characterId === trueCharacter(f.game, s, f.characters)
	);
export const seatOf = (f: Facts, id: CharacterId) =>
	f.seats.find((s) => trueCharacter(f.game, s, f.characters) === id);
export const nominations = (log: DayLog | undefined) =>
	(log?.entries ?? []).filter(
		(e): e is Extract<DayEntry, { kind: 'nomination' }> => e.kind === 'nomination'
	);

/** Characters in play rules for whom say something, with that rule. */
export function inPlayWith<T>(
	f: Facts,
	rule: (r: CharacterRules) => T | undefined
): [CharacterId, T][] {
	return [...f.inPlay].flatMap((id) => {
		const r = rulesFor(f.game, id, f.characters);
		const value = r && rule(r);
		return value === undefined || value === false ? [] : [[id, value] as [CharacterId, T]];
	});
}

/** In-play characters of a type with the reminders that mark whom they chose (`marksChoice`). */
export const choiceMarkers = (f: Facts, type: CharacterType) =>
	inPlayWith(f, (r) => r.marksChoice).filter(([id]) => f.characters.get(id)?.type === type);

/** Whether a character's night information is a number, or works once per game (`infoKind`). */
export const infoIs = (f: Facts, id: CharacterId, kind: 'number' | 'oncePerGame') =>
	rulesFor(f.game, id, f.characters)?.infoKind?.[kind] === true;

export function triples<T>(list: readonly T[]): [T, T, T][] {
	const out: [T, T, T][] = [];
	for (let i = 0; i < list.length; i++)
		for (let j = i + 1; j < list.length; j++)
			for (let k = j + 1; k < list.length; k++) out.push([list[i], list[j], list[k]]);
	return out;
}

/**
 * The two statements the app cannot work out: what the Snake Charmer chose leaves no trace
 * unless it hits the Demon, and declining an ability is not recorded. The Storyteller says
 * whether each holds (`check`).
 */
export function manual(id: string, parts: (f: Facts) => SavantPart[] | undefined): Template {
	return {
		id,
		group: 'manual',
		instances(f) {
			const p = parts(f);
			return p ? [{ blanks: '', parts: p, holds: () => false, manual: true }] : [];
		}
	};
}

/**
 * Whether a character in play may keep a Minion from learning the Demon at the start
 * (`evilInfo.hidesDemon`); fewer than 7 players does too (wiki Glossary, "Minion Info").
 */
export const demonHidden = (f: Facts) => inPlayWith(f, (r) => r.evilInfo?.hidesDemon).length > 0;

export const infoEntries = (log: DayLog | undefined) =>
	(log?.entries ?? []).filter((e): e is Extract<DayEntry, { kind: 'info' }> => e.kind === 'info');

/** Whether a character wakes on the night just gone. */
export function wakes(f: Facts, id: CharacterId | undefined): boolean {
	const c = id === undefined ? undefined : f.characters.get(id);
	return ((f.firstNightJustGone ? c?.firstNight : c?.otherNight) ?? 0) > 0;
}

/** Characters by seat in a game, true characters. */
export const castOf = (f: Facts, g: Game) =>
	new Map(g.seating.map((s) => [s, trueCharacter(g, s, f.characters)] as const));

/**
 * Whether the Demon may pass to another player, from rules data: the Demon's own
 * `death-passes` to a living player of its type (the Imp to a Minion, the Fang Gu to an
 * Outsider), a living `becomes-demon` player while enough others live (the Scarlet Woman), or a
 * living player whose ability `createsDemon` (the Pit-Hag).
 */
export function demonCanPass(f: Facts, w: RegistrationWorld): boolean | undefined {
	const d = demonSeat(f, w);
	if (d === undefined) return undefined;
	const rulesAt = (s: SeatId) => {
		const id = trueCharacter(f.game, s, f.characters);
		return id === undefined ? undefined : rulesFor(f.game, id, f.characters);
	};
	const holds = (s: SeatId) => rulesAt(s)?.gameEnd?.holds ?? [];
	const others = alive(f).filter((s) => s !== d);
	const living = (t: CharacterType) => others.some((s) => w.type(s) === t);
	return (
		holds(d).some((h) => h.then === 'demon-passes' && h.to !== undefined && living(h.to)) ||
		alive(f).some(
			(s) =>
				rulesAt(s)?.createsDemon === true ||
				holds(s).some((h) => h.then === 'becomes-demon' && others.length >= (h.aliveAtLeast ?? 0))
		)
	);
}
