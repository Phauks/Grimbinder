/**
 * Reads a game's parts, each against its own spec (`parts/`). A whole game must set every
 * required part, and every optional part it leaves out plays as that part's fallback; a mode
 * sets only the parts it changes. Each problem is listed with its path (`day.votes`), as the
 * mode reader does, so a file can be fixed in one go.
 */
import { TYPE_ID } from '#lib/core/data/field-spec.ts';
import { readMadeFonts } from '#lib/core/data/fonts.ts';
import { readCards } from '#lib/core/data/info-token-cards.ts';
import { readSpec } from '#lib/core/data/read-spec.ts';
import type { NightSheet } from '#lib/core/data/types.ts';
import { describe, isObject, Issues } from '#lib/core/data/validate.ts';
import { misdealt, MOST_PLAYERS, playerCounts } from './deal-counts.ts';
import { GAME_PARTS, type GamePartKey } from './parts/index.ts';
import type { GamePart } from './parts/part.ts';
import { MOST_STAT, MOST_STATS, STAT_ICON_LENGTH, STAT_NAME_LENGTH } from './parts/playerStats.ts';
import { checkSecretChoices } from './read-secret-choices.ts';
import type { GameParts, Ruleset } from './types.ts';

const PART_KEYS = Object.keys(GAME_PARTS) as GamePartKey[];
const at = (path: string, key: string) => (path ? `${path}.${key}` : key);

/**
 * The parts of a game `raw` sets, read under `path`. `whole`: a whole game, so a required part
 * left out is a problem, an optional one plays as its fallback, and the parts must agree with
 * each other. Otherwise only the parts it sets, as a mode changes them. Undefined on a problem.
 */
export function readGameParts(
	raw: unknown,
	path: string,
	issues: Issues,
	whole: true
): GameParts | undefined;
export function readGameParts(
	raw: unknown,
	path: string,
	issues: Issues,
	whole: false
): Partial<GameParts> | undefined;
export function readGameParts(
	raw: unknown,
	path: string,
	issues: Issues,
	whole: boolean
): Partial<GameParts> | undefined {
	const parts = readParts(GAME_PARTS, raw, path, issues, whole) as Partial<GameParts> | undefined;
	if (!parts || !whole) return parts;
	const before = issues.list.length;
	checkGame(parts as GameParts, path, issues);
	return issues.list.length > before ? undefined : parts;
}

/**
 * `raw` read against `specs`, the parts a game of its kind has (`GAME_PARTS` on the board,
 * `ELECTION_PARTS` for elections), as `readGameParts` does. Undefined on a problem.
 */
export function readParts(
	specs: Readonly<Record<string, GamePart>>,
	raw: unknown,
	path: string,
	issues: Issues,
	whole: boolean
): Record<string, unknown> | undefined {
	if (!isObject(raw)) {
		issues.add(path, `expected object, got ${describe(raw)}`);
		return undefined;
	}
	const before = issues.list.length;
	for (const key of Object.keys(raw)) {
		if (!Object.hasOwn(specs, key)) issues.add(at(path, key), 'unknown part');
	}
	const parts: Record<string, unknown> = {};
	for (const [key, part] of Object.entries(specs)) {
		if (raw[key] === undefined) {
			if (!whole) continue;
			if (part.fallback === undefined) issues.add(at(path, key), 'missing');
			else parts[key] = part.fallback;
			continue;
		}
		parts[key] = readSpec(part.spec, raw[key], at(path, key), issues, undefined);
	}
	return issues.list.length > before ? undefined : parts;
}

/**
 * The parts a game being written plays with, each read on its own so one being edited never
 * hides the rest (the Game designer's How it plays): the file's own part when it reads, else the
 * game it changes, else the part's fallback. A part none of them gives is left out.
 */
export function partsAsPlayed(
	own: Record<string, unknown>,
	base: Record<string, unknown> | undefined
): Partial<GameParts> {
	const parts: Record<string, unknown> = {};
	for (const key of PART_KEYS) {
		for (const raw of [own[key], base?.[key]]) {
			if (raw === undefined) continue;
			const read = readGameParts({ [key]: raw }, '', new Issues(), false);
			if (read?.[key] !== undefined) {
				parts[key] = read[key];
				break;
			}
		}
		if (parts[key] === undefined && GAME_PARTS[key].fallback !== undefined)
			parts[key] = GAME_PARTS[key].fallback;
	}
	return parts as Partial<GameParts>;
}

/** A game's parts alone, without its id, name, version and source. */
export function partsOfGame(game: Ruleset): GameParts {
	return Object.fromEntries(PART_KEYS.map((key) => [key, game[key]])) as GameParts;
}

/** What the parts must agree on between them: the names one part gives that another uses. */
function checkGame(game: GameParts, path: string, issues: Issues): void {
	const add = (key: string, message: string) => issues.add(at(path, key), message);
	checkDealing(game, add);
	checkPlayerStats(game.playerStats, add);
	checkSecretChoices(game.secretChoices, (key, message) => add(`secretChoices${key}`, message));
	const types = new Set<string>(game.types.map((t) => t.id));
	game.types.forEach((type, i) => {
		if (type.shownWith !== undefined && !types.has(type.shownWith)) {
			add(`types[${i}].shownWith`, `no type “${type.shownWith}”`);
		}
	});
	game.alignments.forEach((alignment, i) => {
		if (alignment.win.length === 0 && !alignment.winsAlone)
			add(`alignments[${i}].win`, 'no way to win');
		if (alignment.win.length > 0 && alignment.winsAlone)
			add(`alignments[${i}].winsAlone`, 'its players win on their own, so `win` stays empty');
	});
	// The engine plays one night and one day each round, either first (Trevor, 2026-12-18: a
	// list of named phases), or one day alone (Trevor, 2026-12-22: rounds with no night).
	const runs = game.rounds.phases.map((p) => p.runs).join(',');
	if (runs !== 'night,day' && runs !== 'day,night' && runs !== 'day') {
		add('rounds.phases', 'must be one phase run as a day, with one run as a night or none');
	}
}

/** Each stat has an id of its own, a name and icon that fit, and starts within its limits. */
function checkPlayerStats(
	stats: GameParts['playerStats'],
	add: (key: string, message: string) => void
): void {
	if (stats.length > MOST_STATS) add('playerStats', `no more than ${MOST_STATS}`);
	if (new Set(stats.map((s) => s.id)).size !== stats.length) add('playerStats', 'two share an id');
	stats.forEach((stat, i) => {
		const at = (field: string) => `playerStats[${i}].${field}`;
		if (!TYPE_ID.test(stat.id)) add(at('id'), 'lower-case letters, digits and hyphens');
		if (!stat.name.trim()) add(at('name'), 'missing');
		else if (stat.name.length > STAT_NAME_LENGTH)
			add(at('name'), `no longer than ${STAT_NAME_LENGTH} letters`);
		if (!stat.icon.trim()) add(at('icon'), 'missing');
		else if (stat.icon.length > STAT_ICON_LENGTH) add(at('icon'), 'expected one emoji');
		if (stat.most < 1 || stat.most > MOST_STAT) add(at('most'), `must be 1 to ${MOST_STAT}`);
		if (stat.start > stat.most) add(at('start'), 'more than most');
	});
}

/** The parts every game deals from, whichever way it is played. */
interface Dealing {
	readonly alignments: readonly { readonly id: string }[];
	readonly types: readonly { readonly id: string; readonly alignment?: string }[];
	readonly setup: GameParts['setup'];
}

/** What a game's teams, types and setup sheet must agree on, however it is played. */
export function checkDealing(game: Dealing, add: (key: string, message: string) => void): void {
	const alignments = new Set(game.alignments.map((a) => a.id));
	const types = new Set<string>(game.types.map((t) => t.id));
	if (alignments.size !== game.alignments.length) add('alignments', 'two share an id');
	if (types.size !== game.types.length) add('types', 'two share an id');
	game.types.forEach((type, i) => {
		if (!TYPE_ID.test(type.id)) add(`types[${i}].id`, 'lower-case letters, digits and hyphens');
		if (type.alignment !== undefined && !alignments.has(type.alignment)) {
			add(`types[${i}].alignment`, `no alignment “${type.alignment}”`);
		}
	});
	const { min, max, counts } = game.setup;
	if (min > max) add('setup.min', 'more than setup.max');
	if (min < 1) add('setup.min', 'must be at least 1');
	// A file someone else wrote may name any `max`, and every player count is gone through.
	if (max > MOST_PLAYERS) add('setup.max', `no more than ${MOST_PLAYERS}`);
	else if (counts) checkCounts(game.setup, types, add);
}

/** Every type's rule can be worked out, and together they deal each player one character. */
function checkCounts(
	{ min, max, counts = {} }: GameParts['setup'],
	types: ReadonlySet<string>,
	add: (key: string, message: string) => void
): void {
	const players = playerCounts({ min, max });
	let rest: string | undefined;
	let whole = true;
	for (const [type, rule] of Object.entries(counts)) {
		const path = `setup.counts.${type}`;
		if (!types.has(type)) add(path, 'not one of the types');
		if (rule.kind === 'rest') {
			if (rest) add(path, `only one type is everyone else, and “${rest}” is`);
			else rest = type;
		}
		if (rule.kind === 'range' && rule.min > rule.max) add(`${path}.min`, 'more than max');
		if (rule.kind !== 'each') continue;
		// One missing number says enough: the rest are most likely missing too.
		const missing = players.find((n) => rule.counts[n] === undefined);
		if (missing === undefined) continue;
		add(`${path}.counts.${missing}`, 'missing');
		whole = false;
	}
	const wrong = whole ? misdealt({ min, max, counts }) : undefined;
	if (wrong) add('setup.counts', `deals ${wrong.dealt} characters to ${wrong.players} players`);
}

/** A game the app deals itself, with nobody to pick a count within a range. */
export function checkNoPicks(
	{ counts = {} }: GameParts['setup'],
	add: (key: string, message: string) => void
): void {
	for (const [type, rule] of Object.entries(counts))
		if (rule.kind === 'range') add(`setup.counts.${type}.kind`, 'the app deals, so no one picks');
}

export type GameRead = { ok: true; ruleset: Ruleset } | { ok: false; issues: readonly string[] };

/**
 * `raw` as a bundled game file (`main-game.json`), or as a game a script carries: its id, name,
 * version, source and optional about, info token cards and fonts, then its parts.
 */
export function readGame(raw: unknown): GameRead {
	const issues = new Issues();
	if (!isObject(raw)) {
		issues.add('', 'expected an object');
		return { ok: false, issues: issues.list };
	}
	const { infoTokens, fonts, nightSheet, ...file } = raw;
	const { header, rest } = readHeader(file, issues);
	const cards = readCards(infoTokens, 'infoTokens', issues);
	const made = readMadeFonts(fonts);
	const sheet = readNightSheet(nightSheet, issues);
	const parts = readGameParts(rest, '', issues, true);
	return parts && header && issues.list.length === 0
		? {
				ok: true,
				ruleset: {
					...header,
					...(cards.length ? { infoTokens: cards } : {}),
					...(made ? { fonts: made } : {}),
					...(sheet ? { nightSheet: sheet } : {}),
					...parts
				}
			}
		: { ok: false, issues: issues.list };
}

/** The night order a script's game carries for its characters; none when it has none. */
function readNightSheet(raw: unknown, issues: Issues): NightSheet | undefined {
	if (raw === undefined) return undefined;
	const ids = (list: unknown): list is string[] =>
		Array.isArray(list) && list.every((id) => typeof id === 'string');
	if (isObject(raw) && ids(raw.firstNight) && ids(raw.otherNight))
		return { firstNight: [...raw.firstNight], otherNight: [...raw.otherNight] };
	issues.add('nightSheet', 'expected the ids that wake on the firstNight and the otherNight');
	return undefined;
}

/** What every game's file starts with, whichever way it is played. */
export type GameHeader = Pick<
	Ruleset,
	'id' | 'name' | 'version' | 'fitsFrom' | 'source' | 'about' | 'categories'
>;

/** A game file's header, undefined on a problem, and the `rest` of it: its parts. */
export function readHeader(
	raw: Record<string, unknown>,
	issues: Issues
): { header: GameHeader | undefined; rest: Record<string, unknown> } {
	const before = issues.list.length;
	const { id, name, version, fitsFrom, source, about, categories, ...rest } = raw;
	const top = {
		id,
		name,
		version,
		...(fitsFrom === undefined ? {} : { fitsFrom }),
		source,
		...(about === undefined ? {} : { about })
	};
	for (const [key, value] of Object.entries({ id, name, source })) {
		// A game of one's own may have no page for its rules: its source is empty.
		if (typeof value !== 'string' || (!value && key !== 'source')) {
			issues.add(key, value === undefined ? 'missing' : 'expected text');
		}
	}
	if (about !== undefined && (typeof about !== 'string' || !about.trim())) {
		issues.add('about', 'expected text');
	}
	if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
		issues.add('version', version === undefined ? 'missing' : 'expected a whole number from 1');
	}
	checkFitsFrom(raw, issues);
	if (typeof id === 'string' && !/^[a-z0-9-]+$/.test(id)) {
		issues.add('id', 'must be lower-case letters, digits and dashes');
	}
	const listed = readCategories(categories, 'categories', issues);
	const header =
		listed && issues.list.length === before
			? { ...(top as Omit<GameHeader, 'categories'>), categories: listed }
			: undefined;
	return { header, rest };
}

/** A game's `fitsFrom`, when it has one: one of its versions so far. */
export function checkFitsFrom(raw: Record<string, unknown>, issues: Issues): void {
	const { version, fitsFrom } = raw;
	if (fitsFrom === undefined) return;
	if (typeof fitsFrom !== 'number' || !Number.isInteger(fitsFrom) || fitsFrom < 1)
		issues.add('fitsFrom', 'expected a whole number from 1');
	else if (typeof version === 'number' && fitsFrom > version)
		issues.add('fitsFrom', 'can’t be above the game’s version');
}

/**
 * A game's categories, in its author's own words (Trevor, 2026-12-17: "allow games to be
 * categorized, word games, execution games, etc."; he picked any number in the author's words).
 * New game lists the game under each. Left out, none. Undefined on a problem.
 */
export function readCategories(raw: unknown, path: string, issues: Issues): string[] | undefined {
	if (raw === undefined) return [];
	if (!Array.isArray(raw)) {
		issues.add(path, `expected a list of text, got ${describe(raw)}`);
		return undefined;
	}
	const before = issues.list.length;
	const seen = new Set<string>();
	raw.forEach((category, i) => {
		if (typeof category !== 'string' || !category.trim()) {
			issues.add(`${path}[${i}]`, 'expected text');
		} else if (seen.has(category.trim().toLowerCase())) {
			issues.add(`${path}[${i}]`, 'listed twice');
		} else seen.add(category.trim().toLowerCase());
	});
	return issues.list.length > before ? undefined : raw.map((c: string) => c.trim());
}

/** A bundled game, which must read cleanly: a problem is a bug in the app's own data. */
export function bundledGame(raw: unknown): Ruleset {
	const read = readGame(raw);
	if (!read.ok) throw new Error(`Invalid bundled game:\n${read.issues.join('\n')}`);
	return read.ruleset;
}
