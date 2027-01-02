/**
 * Reads a game mode or special rule from JSON (a shipped one, or one someone wrote) and lists
 * every problem with its path, so a file can be fixed in one go. Character ids are checked
 * against `known` when it is given.
 */
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { readGameBackground } from '#lib/core/backgrounds/background-file.ts';
import { readMadeFonts } from '#lib/core/data/fonts.ts';
import { isObject, Issues } from '#lib/core/data/validate.ts';
import type { CharacterId } from '#lib/core/data/types.ts';
import { fileKind } from './file-kind.ts';
import { checkRuleToken } from './rule-token.ts';
import { CONTENT_FIELDS, readGameContents, typeIdsOf } from './game-contents.ts';
import { appGames, checkGames, type GameNames } from './games.ts';
import { heldGameNames, readHeldFiles } from './held-files.ts';
import { runsSection } from './pool.ts';
import { readSpec } from '#lib/core/data/read-spec.ts';
import { checkFitsFrom, readCategories, readGameParts } from '#lib/core/data/ruleset/read.ts';
import {
	TABLE_READERS,
	tableKindOf,
	type TableKindId
} from '#lib/core/data/ruleset/table-kinds.ts';
import { SETUP_SPECS } from './setup-spec.ts';
import { MAX_SWITCHES, mixesOf, withSwitches } from './switches.ts';
import {
	FILE_SECTIONS,
	GAME_MODE_FORMAT,
	RULE_SECTIONS,
	type AskFile,
	type BluffFile,
	type CombinedSetup,
	type ElectionFile,
	type FileSection,
	type GameFile,
	type GameMode,
	type ModeSection,
	type NightFile,
	type PlaceFile,
	type QuickFile,
	type RoomsFile,
	type TrickFile,
	type RuleSwitch,
	type SpecialRule,
	type TableFile,
	type WordFile
} from './types.ts';

export type ParsedMode = { ok: true; mode: GameMode } | { ok: false; issues: string[] };

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A `kind` a file may carry: only a hint, since its parts say what it is (`fileKind`). */
const KIND_HINTS: readonly unknown[] = [undefined, 'game-mode', 'special-rule'];

/**
 * Reads a file as a game mode: it may set any part. A `kind` of special-rule written in it is
 * dropped, since a file read as a mode is one (an older rule file that sets a whole-game part).
 * `named` is the games it may name, the app's when left out.
 */
export function parseGameMode(
	value: unknown,
	known?: ReadonlySet<CharacterId>,
	named: GameNames = appGames
): ParsedMode {
	if (!isObject(value)) return { ok: false, issues: ['(root): must be an object'] };
	const issues: string[] = [];
	const add = (path: string, message: string) => issues.push(`${path}: ${message}`);
	if (!KIND_HINTS.includes(value.kind)) add('kind', 'must be game-mode or special-rule');
	checkFormat(value, add);
	checkConflicts(value, add);
	checkFile(value, FILE_SECTIONS, add, known, named);
	checkGameParts(value, add, named);
	rulesOnly(value, 'a game mode', add);
	const rules = readRules(value, add, known);
	if (issues.length > 0) return { ok: false, issues };
	const mode: Record<string, unknown> = { ...value, ...(rules ? { rules } : {}) };
	if (value.kind === 'special-rule') delete mode.kind;
	return { ok: true, mode: mode as unknown as GameMode };
}

export type ParsedRule = { ok: true; rule: SpecialRule } | { ok: false; issues: string[] };

export type ParsedGame = { ok: true; game: GameFile } | { ok: false; issues: string[] };

export type ParsedTable = { ok: true; game: TableFile } | { ok: false; issues: string[] };

/** The kind of game the app runs itself that a file is, told by its parts; none on the board. */
const tableKind = (file: object): TableKindId | undefined =>
	'game' in file ? tableKindOf(file.game) : undefined;

/** Whether a whole game's file is a game of elections. */
export const isElectionFile = <T extends object>(file: T): file is Extract<T, ElectionFile> =>
	tableKind(file) === 'election';

/** Whether it is a one night game. */
export const isNightFile = <T extends object>(file: T): file is Extract<T, NightFile> =>
	tableKind(file) === 'one-night';

/** Whether it is a secret word game. */
export const isWordFile = <T extends object>(file: T): file is Extract<T, WordFile> =>
	tableKind(file) === 'word';

/** Whether it is a secret word game of questions. */
export const isAskFile = <T extends object>(file: T): file is Extract<T, AskFile> =>
	tableKind(file) === 'ask';

/** Whether it is a secret word game of places. */
export const isPlaceFile = <T extends object>(file: T): file is Extract<T, PlaceFile> =>
	tableKind(file) === 'place';

/** Whether it is a game of made-up answers. */
export const isBluffFile = <T extends object>(file: T): file is Extract<T, BluffFile> =>
	tableKind(file) === 'bluff';

/** Whether it is a quick guessing game. */
export const isQuickFile = <T extends object>(file: T): file is Extract<T, QuickFile> =>
	tableKind(file) === 'quick';

/** Whether it is a game of two rooms. */
export const isRoomsFile = <T extends object>(file: T): file is Extract<T, RoomsFile> =>
	tableKind(file) === 'rooms';

/** Whether it is a trick-taking card game. */
export const isTrickFile = <T extends object>(file: T): file is Extract<T, TrickFile> =>
	tableKind(file) === 'trick';

/** Whether the app runs the game itself, on a screen of its own, rather than on the board. */
export const isTableFile = <T extends object>(file: T): file is Extract<T, TableFile> =>
	tableKind(file) !== undefined;

/**
 * Reads a whole game the app runs itself (`TableFile`): a game's header, and the parts of its
 * kind, each checked against its own spec and with each other.
 */
export function parseTableGame(value: unknown): ParsedTable {
	if (!isObject(value)) return { ok: false, issues: ['(root): must be an object'] };
	const issues: string[] = [];
	const add = (path: string, message: string) => issues.push(`${path}: ${message}`);
	const categories = checkGameHeader(value, add);
	checkHeader(value, add);
	for (const key of ['setup', 'rules', 'unconfirmed', 'fonts', 'background', ...CONTENT_FIELDS])
		if (value[key] !== undefined) add(key, 'the app runs this game, so it has none');
	const read = new Issues();
	const game = TABLE_READERS[tableKind(value) ?? 'election'].parts(value.game, 'game', read);
	addAll(read, add);
	if (issues.length > 0 || !game) return { ok: false, issues };
	const file: Record<string, unknown> = { ...value, kind: 'game', game };
	if (categories?.length) file.categories = categories;
	else delete file.categories;
	return { ok: true, game: file as unknown as TableFile };
}

/** What only a whole game's header has: its version and categories, which it returns. */
function checkGameHeader(
	value: Record<string, unknown>,
	add: (path: string, message: string) => void
): string[] | undefined {
	if (value.kind !== undefined && value.kind !== 'game') add('kind', 'must be game');
	checkFormat(value, add);
	if (!Number.isInteger(value.version) || (value.version as number) < 1)
		add('version', 'must be a whole number above 0');
	if (value.games !== undefined) add('games', 'a game of its own changes no other game');
	rulesOnly(value, 'a game', add);
	const read = new Issues();
	const categories = readCategories(value.categories, 'categories', read);
	checkFitsFrom(value, read);
	addAll(read, add);
	return categories;
}

/**
 * Reads a whole game of one's own (`GameFile`): a mode's header, its version, and every part of
 * the game, each checked against its own spec and with each other (`readGameParts`), then what the
 * game holds (`readGameContents`).
 */
export function parseGame(value: unknown, known?: ReadonlySet<CharacterId>): ParsedGame {
	if (!isObject(value)) return { ok: false, issues: ['(root): must be an object'] };
	const issues: string[] = [];
	const add = (path: string, message: string) => issues.push(`${path}: ${message}`);
	const categories = checkGameHeader(value, add);
	if (value.fonts !== undefined && !isObject(value.fonts))
		add('fonts', 'must be the fonts by part, { "heading": …, "character": …, "ability": … }');
	const background =
		value.background === undefined ? undefined : readGameBackground(value.background);
	if (background?.ok === false) add(`background${background.where}`, background.problem);
	// A setup section or rule of the game's may name the game's own characters.
	const named = knownIn(value, known);
	checkFile(value, FILE_SECTIONS, add, named);
	const read = new Issues();
	const game = readGameParts(value.game, 'game', read, true);
	addAll(read, add);
	const types = isObject(value.game) ? typeIdsOf(value.game.types) : [];
	const contents = readGameContents(value, types, add);
	// Each is checked as a file of its own, against this game's parts where they read.
	const holder = { id: String(value.id), version: Number(value.version) };
	const names = heldGameNames(holder.id, {
		name: String(value.name),
		...(game ? { parts: game } : {})
	});
	const held = readHeldFiles(
		value.modesAndRules,
		holder,
		(file) => {
			const parsed = parseModeOrRule(file, named, names);
			if (!parsed.ok) return parsed;
			return 'game' in parsed
				? { issues: ['games: a game holds modes and rules, not games'] }
				: { file: 'mode' in parsed ? parsed.mode : parsed.rule, issues: [] };
		},
		add
	);
	const rules = readRules(value, add, named);
	if (issues.length > 0 || !game) return { ok: false, issues };
	const file: Record<string, unknown> = {
		...value,
		kind: 'game',
		game,
		...contents,
		...(rules ? { rules } : {})
	};
	if (categories?.length) file.categories = categories;
	else delete file.categories;
	// A font this build doesn't have is left out, so the game still plays in the reader's own.
	const fonts = readMadeFonts(value.fonts);
	if (fonts) file.fonts = fonts;
	else delete file.fonts;
	if (background?.ok) file.background = background.background;
	if (held.length) file.modesAndRules = held;
	for (const field of CONTENT_FIELDS)
		if (field === 'modesAndRules' ? !held.length : !contents[field]) delete file[field];
	return { ok: true, game: file as unknown as GameFile };
}

/** The characters a file in this game may name: the app's (`known`, once loaded) and its own. */
export const knownIn = (
	game: Record<string, unknown>,
	known: ReadonlySet<CharacterId> | undefined
): ReadonlySet<CharacterId> | undefined => known && new Set([...known, ...ownCharacterIds(game)]);

/** The ids of the characters a game file holds, whatever else is wrong with them. */
function ownCharacterIds(value: Record<string, unknown>): CharacterId[] {
	if (!Array.isArray(value.characters)) return [];
	return value.characters.flatMap((c) =>
		isObject(c) && typeof c.id === 'string' ? [c.id as CharacterId] : []
	);
}

/** The parts of its game a mode or rule changes, each checked against its own spec. */
function checkGameParts(
	value: Record<string, unknown>,
	add: (path: string, message: string) => void,
	named: GameNames
) {
	if (value.game === undefined) return;
	const read = new Issues();
	const parts = readGameParts(value.game, 'game', read, false);
	addAll(read, add);
	if (!parts || !Array.isArray(value.games)) return;
	// Each game it names, with its changes laid over, must still hold together: a mode that
	// changes the types must deal them too.
	for (const entry of value.games) {
		const game = isObject(entry) && typeof entry.id === 'string' && named(entry.id);
		if (!game || !game.parts) continue;
		const whole = new Issues();
		readGameParts({ ...game.parts, ...parts }, 'game', whole, true);
		for (const issue of whole.list) {
			const at = issue.indexOf(': ');
			add(issue.slice(0, at), `${issue.slice(at + 2)}, with ${game.name}`);
		}
	}
}

/** Why a file that sets this part is a game mode, not a special rule (`fileKind`). */
const MODE_ONLY: Partial<Record<ModeSection, string>> = {
	counts:
		'sets up the whole game, so the file is a game mode (a rule changes counts with rules.setupModifier)',
	assignment: 'deals the whole game, so the file is a game mode',
	towns: 'adds towns, so the file is a game mode',
	betweenGames: 'links games, so the file is a game mode'
};

/**
 * Reads a file as a special rule, listing every problem as `parseGameMode` does. A file that
 * sets a whole-game part is a game mode, so each such part is a problem here.
 */
export function parseSpecialRule(
	value: unknown,
	known?: ReadonlySet<CharacterId>,
	named: GameNames = appGames
): ParsedRule {
	if (!isObject(value)) return { ok: false, issues: ['(root): must be an object'] };
	const issues: string[] = [];
	const add = (path: string, message: string) => issues.push(`${path}: ${message}`);
	if (!KIND_HINTS.includes(value.kind)) add('kind', 'must be game-mode or special-rule');
	checkFormat(value, add);
	const parts = isObject(value.setup) ? value.setup : {};
	for (const key of Object.keys(parts)) {
		const reason = MODE_ONLY[key as ModeSection];
		if (reason) add(`setup.${key}`, reason);
	}
	if (isObject(parts.pool) && parts.pool.kind !== 'script-plus-hidden')
		add(
			'setup.pool.kind',
			parts.pool.kind === 'script'
				? 'script is what a game without a pool plays; leave pool out'
				: 'replaces the script, so the file is a game mode'
		);
	checkConflicts(value, add);
	checkFile(value, RULE_SECTIONS, add, known, named);
	checkRuleToken(value, add);
	const rules = readRules(value, add, known);
	checkSwitches(value, add, known, named);
	return issues.length > 0
		? { ok: false, issues }
		: {
				ok: true,
				rule: {
					...value,
					...(rules ? { rules } : {}),
					kind: 'special-rule'
				} as unknown as SpecialRule
			};
}

/**
 * A rule's switches (`switches.ts`): each one's own fields, then the rule with every mix of them
 * on, which must read as a rule too, so no choice on New game can start a game with a rule the
 * app can't read.
 */
function checkSwitches(
	value: Record<string, unknown>,
	add: (path: string, message: string) => void,
	known: ReadonlySet<CharacterId> | undefined,
	named: GameNames
) {
	const { switches, ...rule } = value;
	if (switches === undefined) return;
	if (!Array.isArray(switches) || switches.length > MAX_SWITCHES) {
		add('switches', `must be a list of up to ${MAX_SWITCHES} switches`);
		return;
	}
	let good = true;
	const problem = (path: string, message: string) => {
		good = false;
		add(path, message);
	};
	const ids = new Set<unknown>();
	for (const [i, sw] of switches.entries()) {
		const at = `switches[${i}]`;
		if (!isObject(sw)) {
			problem(at, 'must be an object');
			continue;
		}
		for (const key of Object.keys(sw))
			if (!SWITCH_FIELDS.includes(key)) problem(`${at}.${key}`, 'unknown field');
		if (typeof sw.id !== 'string' || !ID.test(sw.id))
			problem(`${at}.id`, 'must be lower-case letters, digits and dashes');
		else if (ids.has(sw.id)) problem(`${at}.id`, 'is another switch’s id');
		ids.add(sw.id);
		if (typeof sw.name !== 'string' || !sw.name.trim()) problem(`${at}.name`, 'must be a name');
		if (sw.default !== undefined && typeof sw.default !== 'boolean')
			problem(`${at}.default`, 'must be true or false');
		if (sw.set === undefined && sw.add === undefined) problem(at, 'must set or add something');
		for (const change of ['set', 'add'] as const) {
			const parts = sw[change];
			if (parts === undefined) continue;
			if (!isObject(parts)) problem(`${at}.${change}`, 'must be an object');
			else
				for (const [part, fields] of Object.entries(parts)) {
					if (part !== 'setup' && part !== 'rules')
						problem(`${at}.${change}.${part}`, 'a switch changes only setup and rules');
					else if (!isObject(fields)) problem(`${at}.${change}.${part}`, 'must be an object');
				}
		}
	}
	// The rule's own problems are listed already; a mix is read only for what switches bring.
	if (!good || !parseSpecialRule(rule, known, named).ok) return;
	for (const mix of mixesOf(switches as RuleSwitch[])) {
		const read = parseSpecialRule(withSwitches(rule, mix), known, named);
		if (read.ok) continue;
		add('switches', `with ${mix.map((sw) => sw.name).join(' and ')} on, ${read.issues[0]}`);
		return;
	}
}

const SWITCH_FIELDS: readonly string[] = ['id', 'name', 'default', 'set', 'add'];

/** Reads any file: a game mode or a special rule, as its parts say (`fileKind`). */
export function parseModeOrRule(
	value: unknown,
	known?: ReadonlySet<CharacterId>,
	named: GameNames = appGames
): ParsedMode | ParsedRule | ParsedGame {
	switch (fileKind(value)) {
		case 'game':
			return parseGame(value, known);
		case 'special-rule':
			return parseSpecialRule(value, known, named);
		case 'game-mode':
			return parseGameMode(value, known, named);
	}
}

/** A group and a token are a special rule's alone: a mode or game is never a Fabled or Loric. */
function rulesOnly(
	value: Record<string, unknown>,
	kind: string,
	add: (path: string, message: string) => void
) {
	for (const key of ['group', 'token', 'switches'])
		if (value[key] !== undefined) add(key, `only a special rule has one, and this file is ${kind}`);
}

/** `conflictsWith`, for a file of either kind. */
function checkConflicts(
	value: Record<string, unknown>,
	add: (path: string, message: string) => void
) {
	if (value.conflictsWith === undefined) return;
	const c = value.conflictsWith;
	if (!isObject(c) || [c.modes, c.rules].some((l) => l !== undefined && !isTextList(l)))
		add('conflictsWith', 'must list modes and rules by id');
}

const isTextList = (value: unknown): boolean =>
	Array.isArray(value) && value.every((line) => typeof line === 'string');

/** Each problem a reader recorded, added under its own path. */
function addAll(issues: Issues, add: (path: string, message: string) => void) {
	for (const issue of issues.list) {
		const at = issue.indexOf(': ');
		add(issue.slice(0, at), issue.slice(at + 2));
	}
}

/**
 * The file's rules block (`FileRules`), read by the same reader as a character's
 * (`parseCharacterRules`), with each problem added under `rules`. Undefined when it has none.
 */
function readRules(
	value: Record<string, unknown>,
	add: (path: string, message: string) => void,
	known: ReadonlySet<CharacterId> | undefined
) {
	if (value.rules === undefined) return undefined;
	const issues = new Issues();
	const rules = parseCharacterRules(value.rules, 'rules', issues);
	addAll(issues, add);
	if (known)
		for (const [p, id] of characterIds(value.rules, 'rules')) {
			if (!known.has(id)) add(p, `unknown character ${id}`);
		}
	return rules;
}

/** Every field a file of any kind may have at its top, as the guide lists them (`GUIDE_TOP`). */
const FILE_FIELDS: readonly string[] = [
	'kind',
	'format',
	'revision',
	'id',
	'name',
	'games',
	'aliases',
	'about',
	'sources',
	'authors',
	'ai',
	'imported',
	'unconfirmed',
	'conflictsWith',
	'setup',
	'version',
	'fitsFrom',
	'categories',
	'fonts',
	'background',
	...CONTENT_FIELDS,
	'game',
	'group',
	'token',
	'switches',
	'rules'
];

/** Whether the format has this field at the top of a file. */
export const isFileField = (key: string): boolean => FILE_FIELDS.includes(key);

/** A field the format doesn't have is refused, not ignored: the app wouldn't play it. */
export function checkFileFields(
	value: Record<string, unknown>,
	add: (path: string, message: string) => void
) {
	for (const key of Object.keys(value)) if (!isFileField(key)) add(key, 'unknown field');
}

/** The old file number: a file may leave it out, since `revision` says how to read it. */
function checkFormat(value: Record<string, unknown>, add: (path: string, message: string) => void) {
	if (value.format !== undefined && value.format !== GAME_MODE_FORMAT)
		add('format', `must be ${GAME_MODE_FORMAT}`);
}

/** The header every kind of file shares. */
function checkHeader(
	value: Record<string, unknown>,
	add: (path: string, message: string) => void,
	named: GameNames = appGames
) {
	checkFileFields(value, add);
	if (typeof value.id !== 'string' || !ID.test(value.id))
		add('id', 'must be lower-case letters, digits and dashes');
	if (typeof value.name !== 'string' || !value.name.trim()) add('name', 'must be a name');
	// A game of its own changes no other game (`parseGame`), and only a game is listed under
	// categories.
	if (fileKind(value) !== 'game') {
		checkGames(value.games, add, named);
		if (value.fitsFrom !== undefined)
			add('fitsFrom', 'only a game of its own has versions that fit');
		if (value.categories !== undefined) add('categories', 'only a game of its own has categories');
		if (value.fonts !== undefined) add('fonts', 'only a game of its own has fonts');
		if (value.background !== undefined)
			add('background', 'only a game of its own has a background');
		for (const field of CONTENT_FIELDS)
			if (value[field] !== undefined) add(field, 'only a game of its own holds these');
	}
	if (value.about !== undefined && typeof value.about !== 'string') add('about', 'must be text');
	if (value.ai !== undefined && typeof value.ai !== 'boolean') add('ai', 'must be true or false');
	if (value.imported !== undefined && typeof value.imported !== 'boolean')
		add('imported', 'must be true or false');
	if (value.revision !== undefined && !Number.isInteger(value.revision))
		add('revision', 'must be a whole number');
	// A mode of one's own may have none (Trevor, 2026-10-19: no notes as a source).
	if (!Array.isArray(value.sources)) add('sources', 'must be a list of links');
	else
		value.sources.forEach((s, i) => {
			if (!isObject(s) || typeof s.title !== 'string' || typeof s.url !== 'string')
				add(`sources[${i}]`, 'must have a title and a url');
			else if (!/^https:\/\//.test(s.url)) add(`sources[${i}].url`, 'must be an https link');
		});
	if (value.authors !== undefined) {
		if (!Array.isArray(value.authors)) add('authors', 'must be a list of links');
		else
			value.authors.forEach((a, i) => {
				if (!isObject(a) || typeof a.title !== 'string' || typeof a.url !== 'string')
					add(`authors[${i}]`, 'must have a name (title) and the url that names them');
				else if (!/^https:\/\//.test(a.url)) add(`authors[${i}].url`, 'must be an https link');
			});
	}
}

/** Parts that are only instructions, so an item without any says nothing. */
const WORDS_ONLY: ReadonlySet<string> = new Set(['ruleChanges', 'information']);

/** The header and parts both kinds share; `allowed` is the parts this kind may set. */
function checkFile(
	value: Record<string, unknown>,
	allowed: readonly string[],
	add: (path: string, message: string) => void,
	known: ReadonlySet<CharacterId> | undefined,
	named?: GameNames
) {
	checkHeader(value, add, named);
	if (value.unconfirmed !== undefined) {
		if (!Array.isArray(value.unconfirmed)) add('unconfirmed', 'must be a list of parts');
		else
			value.unconfirmed.forEach((p, i) => {
				if (!allowed.includes(p as string))
					add(`unconfirmed[${i}]`, `unknown section ${String(p)}`);
			});
	}

	const setup = value.setup;
	if (!isObject(setup)) {
		add('setup', 'must be an object');
		return;
	}
	const hasText = Array.isArray(setup.text) && setup.text.length > 0;
	for (const [key, raw] of Object.entries(setup)) {
		const path = `setup.${key}`;
		if (!allowed.includes(key)) {
			if (!(key in MODE_ONLY)) add(path, 'unknown section');
			continue;
		}
		const issues = new Issues();
		readSpec(SETUP_SPECS[key as FileSection], raw, path, issues, undefined);
		addAll(issues, add);
		if (known)
			for (const [p, id] of characterIds(raw, path)) {
				if (!known.has(id)) add(p, `unknown character ${id}`);
			}
		if (key === 'assignment' && isObject(raw) && Array.isArray(raw.offers) && !raw.offers.length)
			add(`${path}.offers`, 'must offer at least one character');
		// A rule's plain lines need no instructions: they are its instructions.
		if (key === 'text') continue;
		for (const [i, item] of (Array.isArray(raw) ? raw : [raw]).entries()) {
			const at = Array.isArray(raw) ? `${path}[${i}]` : path;
			if (!isObject(item)) continue;
			if (typeof item.instructions === 'string' && !item.instructions.trim())
				add(`${at}.instructions`, 'must be text');
			else if (
				item.instructions === undefined &&
				// A rule with its own text has said it, unless the part is nothing but instructions.
				(!hasText || WORDS_ONLY.has(key)) &&
				!runsSection({ setup: setup as CombinedSetup }, key as ModeSection)
			)
				add(`${at}.instructions`, 'the Storyteller runs this section, so say what they do');
		}
	}
}

/** Fields holding character ids, with their paths. */
const ID_LISTS = [
	'banned',
	'notChoosable',
	'inPlay',
	'onScript',
	'ruleCharacters',
	'characters',
	'together',
	'grants'
];

function characterIds(item: unknown, path: string): [string, CharacterId][] {
	const found: [string, CharacterId][] = [];
	if (!isObject(item)) return found;
	for (const [key, value] of Object.entries(item)) {
		if (ID_LISTS.includes(key) && Array.isArray(value))
			value.forEach((id, i) => typeof id === 'string' && found.push([`${path}.${key}[${i}]`, id]));
		else if (key === 'onlyFor' && Array.isArray(value))
			value.forEach((o, i) => {
				if (isObject(o) && typeof o.characterId === 'string')
					found.push([`${path}.onlyFor[${i}].characterId`, o.characterId]);
			});
		else if (isObject(value)) found.push(...characterIds(value, `${path}.${key}`));
		else if (Array.isArray(value))
			value.forEach((v, i) => found.push(...characterIds(v, `${path}.${key}[${i}]`)));
	}
	return found;
}
