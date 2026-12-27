/**
 * Shared files keep reading (Trevor, 2026-12-17, from Tabletop Simulator's 2.0 update, which
 * broke the Workshop mods people had published): a game, game mode or special rule written for
 * any revision from `KEPT_FROM_REVISION` on still opens in every later build. Saved games and
 * device records are still never migrated; a file someone else published can't be re-saved by
 * the person who downloads it, so it is upgraded as it is read instead.
 *
 * `GAME_MODE_REVISION` goes up only when older files must be converted (Trevor, 2026-12-22), and
 * the step from the old revision goes here. `kept-files/` holds real files of every kind as each
 * revision wrote them, with what they read as; `kept-files.test.ts` reads them all, so a change
 * that would alter one fails until it has its step. Then raise the revision, add the step and
 * run `npm run format:freeze`. Before 47 the number rose with every change, so many of those
 * steps change nothing.
 */
import type { CharacterId } from '#lib/core/data/index.ts';
import { MOST_PLAYERS, rulesFromTable } from '#lib/core/data/ruleset/deal-counts.ts';
import { isObject } from '#lib/core/data/validate.ts';
import type { GameRule } from '#lib/core/model/game-rule.ts';
import { fileKind } from './file-kind.ts';
import { GAME_MODE_REVISION, KEPT_FROM_REVISION } from './guide-fields.ts';
import type { GameNames } from './games.ts';
import { heldAlone, heldIn } from './held-files.ts';
import {
	isTableFile,
	isFileField,
	parseTableGame,
	parseGame,
	parseGameMode,
	parseSpecialRule,
	type ParsedTable,
	type ParsedGame,
	type ParsedMode,
	type ParsedRule
} from './validate.ts';
import type { SpecialRule } from './types.ts';

export { KEPT_FROM_REVISION };

/** Turns a file written for one revision into the same file for the next. */
export type UpgradeStep = (file: Record<string, unknown>) => Record<string, unknown>;

/** `UPGRADES[r]` takes a file from revision `r` to `r + 1`. */
export const UPGRADES: Readonly<Record<number, UpgradeStep>> = {
	// 23 added the optional `version` and `game` fields: older files read unchanged.
	22: (file) => file,
	// 24: a whole game that leaves out setup, day or death no longer plays them as Blood on the
	// Clocktower (Trevor, 2026-12-18: a part left out does nothing), so a game written before
	// keeps the parts it played with.
	23: (file) =>
		fileKind(file) === 'game' && isObject(file.game)
			? { ...file, game: { ...CLOCKTOWER_PARTS_BEFORE_24, ...file.game } }
			: file,
	// 25 added the `nominations` part, whose limits a game that leaves it out doesn't have; a
	// whole game written before it played with Blood on the Clocktower's, so it keeps them.
	24: (file) =>
		fileKind(file) === 'game' && isObject(file.game)
			? { ...file, game: { nominations: CLOCKTOWER_LIMITS_BEFORE_25, ...file.game } }
			: file,
	// 26 added a type's `role`, dealt when left out. Before it, the Traveller type joined beyond
	// the table and the Fabled and Loric types were rules, so a whole game keeps them that way.
	25: (file) =>
		fileKind(file) === 'game' && isObject(file.game) && Array.isArray(file.game.types)
			? { ...file, game: { ...file.game, types: file.game.types.map(roleBefore26) } }
			: file,
	// 27 let a mode change parts of its game (`game` in a mode file): older files read unchanged.
	26: (file) => file,
	// 28 made `rounds` a list of named phases (Trevor, 2026-12-18): a file's nights and days
	// become its night phase then its day phase, with the same names.
	27: (file) =>
		isObject(file.game) && isObject(file.game.rounds) && file.game.rounds.kind === 'night-day'
			? { ...file, game: { ...file.game, rounds: phasesBefore28(file.game.rounds) } }
			: file,
	// 29 let a game list its categories (`categories`): older files read unchanged.
	28: (file) => file,
	// 30 added the game's word for an Interaction Override (`terms.override`, `overrides`). Before
	// it every game called them Jinxes, so a whole game written before it keeps that word.
	29: (file) =>
		fileKind(file) === 'game' && isObject(file.game) && isObject(file.game.terms)
			? {
					...file,
					game: {
						...file.game,
						terms: { override: 'Jinx', overrides: 'Jinxes', ...file.game.terms }
					}
				}
			: file,
	// 31 added `scripts`, a script's usual counts, a guide only: older files read unchanged.
	30: (file) => file,
	// 32 added a special rule's optional `group` and `token` (M103): older files read unchanged.
	31: (file) => file,
	// 33 moved a token's type to the game model (M103 step 2): files read unchanged.
	32: (file) => file,
	// 34 added the optional `winsAlone` of an alignment and of a character's `gameEnd` rules:
	// older files read unchanged.
	33: (file) => file,
	// 35 added `linkedDeath.ownTeam`: older files read unchanged.
	34: (file) => file,
	// 36 added the `keepsFrom` part and `learns`' `notCharacters` and `neighbours`: older files
	// read unchanged.
	35: (file) => file,
	// 37 added the `extraExecutions` part, `execution.insteadOf` "anyone" and `becomes.into`
	// "carrier-character": older files read unchanged.
	36: (file) => file,
	// 38 let a game hold characters, scripts and info tokens (M136): older files read unchanged.
	37: (file) => file,
	// 39 added a team's optional `colour`: files read unchanged.
	38: (file) => file,
	// 40 let a game's rounds be a day alone, with no night: files read unchanged.
	39: (file) => file,
	// 41 let each game say who can run it (`host`), in place of the night's `narrated`.
	40: (file) =>
		isObject(file.game) && isObject(file.game.night) && 'narrated' in file.game.night
			? { ...file, game: hostBefore41(file.game, file.game.night) }
			: file,
	// 42 let a whole game be one of elections (`election`): files read unchanged.
	41: (file) => file,
	// 43 gave a game of elections a short word for the partner's mark, which it may leave out:
	// files read unchanged.
	42: (file) => file,
	// 44 let a game say whether the table sees private talks (`communication.talksDay` and
	// `talksNight`): older files read unchanged, with none.
	43: (file) => file,
	// 45 added who nominates (`nominations.by`), the host when left out: files read unchanged.
	44: (file) => file,
	// 46 let a game say whether spectators talk and show their cameras. Before it they never did,
	// so a file that sets how people talk online keeps them listening.
	45: (file) =>
		isObject(file.game) && isObject(file.game.communication)
			? {
					...file,
					game: {
						...file.game,
						communication: {
							spectatorVoice: false,
							spectatorVideo: false,
							...file.game.communication
						}
					}
				}
			: file,
	// 47 let a night step belong to every player of a type (`typeNightStep`), and gave
	// `wakesWhen`, `linkedDeath` and `winsAlone` more choices. Fields the format doesn't have
	// were ignored before it and are refused since, so they are dropped.
	46: (file) => withoutUnknownFields(file),
	// 48 took "standard" out of the setup sections and gave bluffs a number, 0 to 3 (Trevor,
	// 2026-12-23), in a mode or rule and in a game's night.
	47: (file) => ({
		...file,
		...(isObject(file.setup) ? { setup: setupBefore48(file.setup) } : {}),
		...(isObject(file.game) && isObject(file.game.night)
			? { game: { ...file.game, night: nightBefore48(file.game.night) } }
			: {})
	}),
	// 49 made how many of each type are dealt a rule for each type (Trevor, 2026-12-23), in place
	// of a table of counts by player count, or of `free` for a game whose host picks them.
	48: (file) =>
		isObject(file.game) && isObject(file.game.setup)
			? { ...file, game: { ...file.game, setup: rulesBefore49(file.game.setup) } }
			: file,
	// 50 let each game say how it treats late players (Trevor, 2026-12-24). A game with a type that
	// joins treated them all as Blood on the Clocktower treats its Travellers, so it keeps that.
	49: (file) =>
		isObject(file.game) &&
		Array.isArray(file.game.types) &&
		file.game.types.some((type) => isObject(type) && type.role === 'joins')
			? { ...file, game: { latePlayers: CLOCKTOWER_LATE_PLAYERS_BEFORE_50, ...file.game } }
			: file
};

/**
 * Revision 47's setup sections as revision 48 has them. A section of kind "standard" changed
 * nothing, so it is left out; but a file with `counts` is a game mode, so that one keeps the
 * setup table by its own name.
 */
function setupBefore48(setup: Record<string, unknown>): Record<string, unknown> {
	const kept = Object.entries(setup).flatMap(([section, value]): [string, unknown][] => {
		if (!isObject(value)) return [[section, value]];
		const { kind, ...rest } = value;
		if (kind === 'standard')
			return section === 'counts' ? [[section, { ...value, kind: 'table' }]] : [];
		return [[section, section === 'bluffs' && kind === 'none' ? { count: 0, ...rest } : value]];
	});
	return Object.fromEntries(kept);
}

/** Revision 47's night, whose Demon learned three bluffs or none, with how many. */
const nightBefore48 = (night: Record<string, unknown>): Record<string, unknown> =>
	typeof night.bluffs === 'boolean' ? { ...night, bluffs: night.bluffs ? 3 : 0 } : night;

/** Revision 48's `table` or `free` setup as revision 49's rules, dealing exactly the same. */
function rulesBefore49({
	kind,
	min,
	max,
	counts,
	...rest
}: Record<string, unknown>): Record<string, unknown> {
	const ends = { min, max: typeof max === 'number' ? Math.min(max, MOST_PLAYERS) : max };
	if (kind !== 'table' || !isObject(counts))
		return { ...ends, ...(counts === undefined ? {} : { counts }), ...rest };
	const table = Object.fromEntries(
		Object.entries(counts).flatMap(([players, row]) =>
			isObject(row) ? [[players, row as Record<string, number>]] : []
		)
	);
	return { ...ends, counts: rulesFromTable(table, Number(ends.min), Number(ends.max)), ...rest };
}

/** The file with only the top fields the format has. */
const withoutUnknownFields = (file: Record<string, unknown>): Record<string, unknown> =>
	Object.fromEntries(Object.entries(file).filter(([key]) => isFileField(key)));

/** Revision 40's `night.narrated` as revision 41's `host`: true is either, false a person. */
function hostBefore41(
	game: Record<string, unknown>,
	{ narrated, ...night }: Record<string, unknown>
): Record<string, unknown> {
	return { host: { by: narrated === true ? 'either' : 'person' }, ...game, night };
}

/** Revision 27's nights and days (`kind: 'night-day'`) as revision 28's list of phases. */
function phasesBefore28(rounds: Record<string, unknown>): Record<string, unknown> {
	const { night, day, firstNightNumber, firstNight, nightOrder } = rounds;
	return {
		phases: [
			{
				runs: 'night',
				name: night,
				...(firstNightNumber === undefined ? {} : { firstNumber: firstNightNumber }),
				...(firstNight === undefined ? {} : { first: firstNight })
			},
			{ runs: 'day', name: day }
		],
		nightOrder
	};
}

/** The role a type had, by its id, until revision 26 gave each type its own. */
function roleBefore26(type: unknown): unknown {
	if (!isObject(type) || type.role !== undefined) return type;
	if (type.id === 'traveller') return { ...type, role: 'joins' };
	if (type.id === 'fabled' || type.id === 'loric') return { ...type, role: 'rule' };
	return type;
}

/** What a whole game that left these parts out played with until revision 24. */
const CLOCKTOWER_PARTS_BEFORE_24 = {
	setup: {
		min: 5,
		max: 15,
		counts: {
			townsfolk: { kind: 'rest' },
			outsider: {
				kind: 'each',
				counts: { 5: 0, 6: 1, 7: 0, 8: 1, 9: 2, 10: 0, 11: 1, 12: 2, 13: 0, 14: 1, 15: 2 }
			},
			minion: { kind: 'steps', start: 1, from: 10, every: 3 },
			demon: { kind: 'same', count: 1 }
		}
	},
	day: { kind: 'block', votes: 'sequence' },
	death: { reveal: 'none', speak: true, vote: 'once' }
};

/** The nomination limits of every game until revision 25, whose host recorded each nomination. */
const CLOCKTOWER_LIMITS_BEFORE_25 = {
	perDay: 1,
	livingOnly: true,
	nominatedOnce: true,
	executionsPerDay: 1
};

/** How every game with a type that joins treated late players until revision 50. */
const CLOCKTOWER_LATE_PLAYERS_BEFORE_50 = {
	join: 'any-time',
	character: 'own-type',
	team: 'host',
	known: true,
	removed: 'exile',
	counted: false
};

export type Upgraded = { ok: true; file: unknown } | { ok: false; issues: string[] };

/**
 * `file` as the current revision reads it. A file that names no revision is taken as written
 * for this one; a file older than `KEPT_FROM_REVISION` is read as it is, as before. A file
 * from a newer build can't be read until this app is refreshed.
 */
export function upgradeFile(
	file: unknown,
	upgrades: Readonly<Record<number, UpgradeStep>> = UPGRADES,
	to: number = GAME_MODE_REVISION
): Upgraded {
	if (!isObject(file)) return { ok: true, file };
	const from = file.revision;
	// No revision, or one the parser will report as not a whole number.
	if (typeof from !== 'number' || !Number.isInteger(from)) return { ok: true, file };
	if (from > to)
		return {
			ok: false,
			issues: [
				`revision: written for revision ${from}, newer than this app's ${to}; Refresh the app`
			]
		};
	if (from < KEPT_FROM_REVISION || from === to) return { ok: true, file };
	let next: Record<string, unknown> = file;
	for (let r = from; r < to; r++) {
		const step = upgrades[r];
		if (!step) return { ok: false, issues: [`revision: no upgrade from revision ${r}`] };
		next = stepHeld(step(next), step);
	}
	return { ok: true, file: { ...next, revision: to } };
}

/** A game's own modes and rules, each taken through the same step as a file of its own. */
function stepHeld(file: Record<string, unknown>, step: UpgradeStep): Record<string, unknown> {
	if (!Array.isArray(file.modesAndRules)) return file;
	const holder = { id: String(file.id), version: Number(file.version) };
	return {
		...file,
		modesAndRules: file.modesAndRules.map((held: unknown) =>
			isObject(held) ? heldIn(step(heldAlone(held, holder))) : held
		)
	};
}

/** The file with the current revision written in, for saving or sharing. */
export function stampRevision<T extends object>(file: T): T & { revision: number } {
	return { ...file, revision: GAME_MODE_REVISION };
}

/**
 * The upgraded file without its `revision`: a stamp on the file as saved or shared, not part of
 * the mode or rule, so a game's kept rules compare equal to the same rules chosen again.
 */
function unstamped(file: unknown): unknown {
	if (!isObject(file) || file.revision === undefined) return file;
	const rest: Record<string, unknown> = { ...file };
	delete rest.revision;
	return rest;
}

/** What a reader answers when a file has a field, part or choice this build doesn't know. */
const UNKNOWN = /: (?:unknown (?:field|part|section|value)|expected one of: )/;

/**
 * The problems found, and what to try when one is something this build doesn't know: the
 * revision doesn't rise for an optional addition, so only this tells a newer file apart.
 */
export function withRefreshHint(issues: readonly string[]): string[] {
	if (!issues.some((issue) => UNKNOWN.test(issue))) return [...issues];
	return [
		...issues,
		'(file): what this app doesn’t know may be a typo, or written for a newer version; Refresh the app to check'
	];
}

const hinted = <T extends { ok: true }>(
	read: T | { ok: false; issues: string[] }
): T | { ok: false; issues: string[] } =>
	read.ok ? read : { ok: false, issues: withRefreshHint(read.issues) };

/** `parseGameMode` of the file upgraded to the current revision. */
export function readGameModeFile(
	value: unknown,
	known?: ReadonlySet<CharacterId>,
	named?: GameNames
): ParsedMode {
	const up = upgradeFile(value);
	return up.ok ? hinted(parseGameMode(unstamped(up.file), known, named)) : up;
}

/** `parseSpecialRule` of the file upgraded to the current revision. */
export function readSpecialRuleFile(
	value: unknown,
	known?: ReadonlySet<CharacterId>,
	named?: GameNames
): ParsedRule {
	const up = upgradeFile(value);
	return up.ok ? hinted(parseSpecialRule(unstamped(up.file), known, named)) : up;
}

/** `parseGame` of the file upgraded to the current revision. */
export function readGameFile(value: unknown, known?: ReadonlySet<CharacterId>): ParsedGame {
	const up = upgradeFile(value);
	return up.ok ? hinted(parseGame(unstamped(up.file), known)) : up;
}

/** A whole game's file, whichever way it is played: on the board, or by the app itself. */
export function readAnyGameFile(
	value: unknown,
	known?: ReadonlySet<CharacterId>
): ParsedGame | ParsedTable {
	if (!isObject(value) || !isTableFile(value)) return readGameFile(value, known);
	const up = upgradeFile(value);
	return up.ok ? hinted(parseTableGame(unstamped(up.file))) : up;
}

/**
 * The special rules a game keeps (M103 step 2c): its kept rules with no group, each read as the
 * file it was added as. Fabled and Loric are kept by their group and read as characters, so they
 * aren't here; a kept rule that no longer reads as a file is left out, as an unreadable file is.
 */
export function keptSpecialRules(rules: readonly GameRule[] | undefined): SpecialRule[] {
	return (rules ?? []).flatMap((rule) => {
		if (rule.group !== undefined) return [];
		const read = readSpecialRuleFile(rule);
		return read.ok ? [read.rule] : [];
	});
}

/** A special rule as the game keeps it: the whole file, stamped with its revision. */
export function gameRuleOf(rule: SpecialRule): GameRule {
	return stampRevision(rule);
}
