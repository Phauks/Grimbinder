/**
 * A game's own tests, kept as data beside the game (M100; Trevor, 2026-12-17, picked option B
 * of "Tests that travel with Workshop items"): each game the app bundles, and later each
 * Workshop item, keeps a tests file next to its data file (`werewolf.json` and
 * `werewolf.tests.json`), at the same version. A tests file is data the engine reads, never code
 * it runs, so one downloaded from the Workshop is as safe to run as the item itself.
 *
 * A tests file may name the script its tests play on (`script`: a bundled script's id, or the
 * characters on it, a custom one as its script entry), then lists the tests. Without one they play on the test script (Trouble
 * Brewing and the characters tests most often need). A test is:
 * 1. `cast`: the characters in seat order, one seat each (Ana, Ben, Cat, ...), as `scenario`
 *    takes them; left out when no check needs a game (`setup.counts`);
 * 2. `steps`, run in order: what happens (`{ "dies": 3 }`, `steps.ts`), and checks, which ask the
 *    engine a question at that point (`{ "probe": "day.votesNeeded", "is": 4 }`, `probes/`);
 * 3. `source`: where in the game's rules the test comes from, in our words, and `quote`: the
 *    rules' own words, kept in the repo only;
 * 4. `waits`: set while the engine can't pass the test yet, naming the plan ID that owns the gap
 *    (as `it.fails` does in the TypeScript rules tests);
 * 5. `script`: a script for this test alone, as the file's; `jinx`: the other character of the
 *    jinx the test checks, in a character's tests file.
 *
 * Seats in free-form values (a `do` step's command, an `any` argument, an expected value) are
 * "@" and the seat's place or first character: "@2", "@imp" (`seats.ts`).
 *
 * A check has one expectation: `is` (equal), `matches` (has these fields, as Vitest's
 * `toMatchObject`), `includes` (a list with an item that matches) or `contains` (text with this
 * text in it, or a list with an item equal to it); `"not": true` turns it round, and `"at"`
 * checks one part of the answer by its path ("0.reminder", "@imp", "-1" for the last item,
 * "length" for a list's length).
 *
 * A game of elections (Crooked Council, Dry County) and a one night game (Before Sunup, The Pie Thief) use
 * the same format with steps and probes of their own, and no script (`elections.ts`,
 * `one-night.ts`).
 */
import { isObject } from '#lib/core/data/validate.ts';
import { PROBES, type ProbeId } from './probes/index.ts';
import { STEPS, type StepId } from './steps.ts';

/** How a check compares the engine's answer with the expected value. */
export const EXPECTATIONS = ['is', 'matches', 'includes', 'contains'] as const;
export type Expectation = (typeof EXPECTATIONS)[number];

/** Asks the engine one question and says what the answer must be. */
export interface Check<P extends string = ProbeId> {
	probe: P;
	/** The probe's arguments, as its spec names them (`players`, `night`). */
	args: Record<string, unknown>;
	expect: Expectation;
	value: unknown;
	/** True when the answer must not meet the expectation. */
	not?: boolean;
	/** A part of the answer to check, by its path ("0.reminder"), as `game.at` takes one. */
	at?: string;
}

/** One thing that happens in the game: a step's id and what it is given. */
export interface Step<S extends string = StepId> {
	step: S;
	value: unknown;
}

/**
 * A bundled script's id, or the characters on the script: an official character by id, a
 * custom one as its script entry ({ "id", "name", "team", "ability", "rules", ... }).
 */
export type TestScript = string | (string | Record<string, unknown>)[];

export interface ItemTest<S extends string = StepId, P extends string = ProbeId> {
	name: string;
	source?: string;
	quote?: string;
	waits?: string;
	script?: TestScript;
	jinx?: string;
	cast?: string[];
	steps: (Step<S> | Check<P>)[];
}

export interface ItemTestsFile<S extends string = StepId, P extends string = ProbeId> {
	/** The script the tests play on; the test script when left out. */
	script?: TestScript;
	tests: ItemTest<S, P>[];
}

export function isCheck<S extends string, P extends string>(
	entry: Step<S> | Check<P>
): entry is Check<P> {
	return 'probe' in entry;
}

/**
 * What the tests of one kind of game may use: what can happen in it, and what a check may ask.
 * A game on the board has `STEPS` and `PROBES`; a game of elections and a one night game
 * their own (`elections.ts`, `one-night.ts`).
 */
export interface TestKit<S extends string, P extends string> {
	steps: Record<S, { check(value: unknown, seats: number): string | undefined }>;
	probes: Record<P, { about: string; game: boolean; args: Record<string, ArgSpec> }>;
	/** Its tests play on a script, which a file or a test may name. */
	scripts: boolean;
}

/** The kit's steps and probes by any id, as the reader looks up what a file wrote. */
export type AnyKit = TestKit<string, string>;
/** A test, and a tests file, of either kind of game. */
export type AnyItemTest = ItemTest<string, string>;

export const BOARD_KIT: TestKit<StepId, ProbeId> = { steps: STEPS, probes: PROBES, scripts: true };

const TEST_KEYS = new Set(['name', 'source', 'quote', 'waits', 'script', 'jinx', 'cast', 'steps']);
const TEXT_KEYS = ['source', 'quote', 'waits', 'jinx'] as const;
/** The keys of a check that are not the probe's arguments or its expectation. */
const CHECK_KEYS = new Set(['probe', 'not', 'at']);

function scriptProblem(value: unknown, kit: AnyKit): string | undefined {
	if (value === undefined) return undefined;
	if (!kit.scripts) return 'this game plays without a script';
	if (typeof value === 'string' && value !== '') return undefined;
	const entry = (v: unknown) => isText(v) || (isObject(v) && isText(v.id));
	if (Array.isArray(value) && value.length > 0 && value.every(entry)) return undefined;
	return "a bundled script's id, or a list of characters: ids, or a custom character's script entry";
}

export interface ReadTests<S extends string = StepId, P extends string = ProbeId> {
	file?: ItemTestsFile<S, P>;
	problems: string[];
}

/**
 * Reads a tests file, with a problem for each part it can't read, saying where it is. It is
 * read as a board game's unless `kit` is another kind of game's.
 */
export function parseItemTests(json: unknown): ReadTests;
export function parseItemTests<S extends string, P extends string>(
	json: unknown,
	kit: TestKit<S, P>
): ReadTests<S, P>;
export function parseItemTests(json: unknown, kit: AnyKit = BOARD_KIT): ReadTests<string, string> {
	const problems: string[] = [];
	if (!isObject(json)) return { problems: ['a tests file is an object'] };
	for (const key of Object.keys(json)) {
		if (key !== 'script' && key !== 'tests') problems.push(`unknown field "${key}"`);
	}
	const scriptIssue = scriptProblem(json.script, kit);
	if (scriptIssue) problems.push(`script: ${scriptIssue}`);
	if (!Array.isArray(json.tests) || json.tests.length === 0) {
		problems.push('tests: a list of at least one test');
		return { problems };
	}
	const names = new Set<string>();
	const tests = json.tests.flatMap((raw, i) => {
		const test = parseTest(raw, `tests[${i}]`, problems, kit);
		if (test && names.has(test.name))
			problems.push(`tests[${i}]: a second test named "${test.name}"`);
		if (test) names.add(test.name);
		return test ? [test] : [];
	});
	if (problems.length > 0) return { problems };
	return {
		file: { ...(json.script === undefined ? {} : { script: json.script as TestScript }), tests },
		problems
	};
}

function parseTest(
	raw: unknown,
	at: string,
	problems: string[],
	kit: AnyKit
): ItemTest<string, string> | undefined {
	if (!isObject(raw)) {
		problems.push(`${at}: a test is an object`);
		return undefined;
	}
	const before = problems.length;
	for (const key of Object.keys(raw)) {
		if (!TEST_KEYS.has(key)) problems.push(`${at}: unknown field "${key}"`);
	}
	if (typeof raw.name !== 'string' || raw.name === '') problems.push(`${at}.name: a name`);
	for (const key of TEXT_KEYS) {
		if (raw[key] !== undefined && typeof raw[key] !== 'string') {
			problems.push(`${at}.${key}: text`);
		}
	}
	const scriptIssue = scriptProblem(raw.script, kit);
	if (scriptIssue) problems.push(`${at}.script: ${scriptIssue}`);
	const cast = raw.cast;
	if (
		cast !== undefined &&
		(!Array.isArray(cast) || cast.length === 0 || !cast.every((c) => typeof c === 'string'))
	) {
		problems.push(`${at}.cast: a list of character ids, one per seat`);
	}
	const seats = Array.isArray(cast) ? cast.length : 0;
	const steps: (Step<string> | Check<string>)[] = [];
	if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
		problems.push(`${at}.steps: a list of steps and checks`);
	} else {
		raw.steps.forEach((entry, i) => {
			const parsed = parseEntry(entry, `${at}.steps[${i}]`, seats, problems, kit);
			if (parsed) steps.push(parsed);
		});
		if (!raw.steps.some((entry) => isObject(entry) && 'probe' in entry)) {
			problems.push(`${at}.steps: at least one check`);
		}
	}
	if (problems.length > before) return undefined;
	return {
		name: raw.name as string,
		...(raw.source === undefined ? {} : { source: raw.source as string }),
		...(raw.quote === undefined ? {} : { quote: raw.quote as string }),
		...(raw.waits === undefined ? {} : { waits: raw.waits as string }),
		...(raw.script === undefined ? {} : { script: raw.script as TestScript }),
		...(raw.jinx === undefined ? {} : { jinx: raw.jinx as string }),
		...(cast === undefined ? {} : { cast: cast as string[] }),
		steps
	};
}

function parseEntry(
	raw: unknown,
	at: string,
	seats: number,
	problems: string[],
	kit: AnyKit
): Step<string> | Check<string> | undefined {
	if (!isObject(raw)) {
		problems.push(`${at}: a step or a check is an object`);
		return undefined;
	}
	if ('probe' in raw) return parseCheck(raw, at, seats, problems, kit);
	const keys = Object.keys(raw);
	const id = keys[0];
	if (keys.length !== 1 || !Object.hasOwn(kit.steps, id)) {
		problems.push(`${at}: one of the steps ${Object.keys(kit.steps).join(', ')}, or a check`);
		return undefined;
	}
	if (seats === 0) {
		problems.push(`${at}: a step needs a cast`);
		return undefined;
	}
	const problem = kit.steps[id].check(raw[id], seats);
	if (problem) {
		problems.push(`${at}.${id}: ${problem}`);
		return undefined;
	}
	return { step: id, value: raw[id] };
}

function parseCheck(
	raw: Record<string, unknown>,
	at: string,
	seats: number,
	problems: string[],
	kit: AnyKit
): Check<string> | undefined {
	const id = raw.probe;
	if (typeof id !== 'string' || !Object.hasOwn(kit.probes, id)) {
		problems.push(`${at}.probe: no probe "${String(id)}"`);
		return undefined;
	}
	const probe = kit.probes[id];
	const before = problems.length;
	if (probe.game && seats === 0) problems.push(`${at}: ${id} needs a cast`);
	const expectations = EXPECTATIONS.filter((e) => e in raw);
	if (expectations.length !== 1) {
		problems.push(`${at}: one of ${EXPECTATIONS.join(', ')}`);
	}
	if (raw.not !== undefined && raw.not !== true) problems.push(`${at}.not: true, or left out`);
	if (raw.at !== undefined && (typeof raw.at !== 'string' || raw.at === '')) {
		problems.push(`${at}.at: a path into the answer, such as "0.reminder"`);
	}
	const args: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(raw)) {
		if (CHECK_KEYS.has(key) || (EXPECTATIONS as readonly string[]).includes(key)) {
			continue;
		}
		const spec = probe.args[key];
		if (!spec) {
			problems.push(`${at}: ${id} has no argument "${key}"`);
			continue;
		}
		const problem = argProblem(spec, value);
		if (problem) problems.push(`${at}.${key}: ${problem}`);
		args[key] = value;
	}
	for (const [key, spec] of Object.entries(probe.args)) {
		if (!spec.optional && !(key in raw)) problems.push(`${at}: ${id} needs "${key}"`);
	}
	if (problems.length > before) return undefined;
	const expect = expectations[0];
	return {
		probe: id,
		args,
		expect,
		value: raw[expect],
		...(raw.not === true ? { not: true } : {}),
		...(typeof raw.at === 'string' ? { at: raw.at } : {})
	};
}

/**
 * What a probe's argument may be: a player count, one of a list, a seat (its place in the cast
 * or a character cast there) or a list of seats, a character id or a list of them, text, a
 * number, true or false, or `any` value (a command, an answer), whose "@seat" texts name seats.
 */
export type ArgSpec =
	| { kind: 'players'; optional?: boolean }
	| { kind: 'choice'; of: readonly string[]; optional?: boolean }
	| {
			kind: 'seat' | 'seats' | 'character' | 'characters' | 'text' | 'number' | 'boolean' | 'any';
			optional?: boolean;
	  };

function isSeat(value: unknown): boolean {
	return (Number.isInteger(value) && (value as number) >= 0) || isText(value);
}

function isText(value: unknown): boolean {
	return typeof value === 'string' && value !== '';
}

function argProblem(spec: ArgSpec, value: unknown): string | undefined {
	switch (spec.kind) {
		case 'players':
			return Number.isInteger(value) && (value as number) > 0 ? undefined : 'a player count';
		case 'choice':
			return spec.of.includes(value as string) ? undefined : `one of ${spec.of.join(', ')}`;
		case 'seat':
			return isSeat(value) ? undefined : 'a seat: its place in the cast or a character in it';
		case 'seats':
			return Array.isArray(value) && value.every(isSeat) ? undefined : 'a list of seats';
		case 'character':
		case 'text':
			return isText(value) ? undefined : 'text';
		case 'characters':
			return Array.isArray(value) && value.every(isText) ? undefined : 'a list of character ids';
		case 'number':
			return typeof value === 'number' ? undefined : 'a number';
		case 'boolean':
			return typeof value === 'boolean' ? undefined : 'true or false';
		case 'any':
			return value === undefined ? 'a value' : undefined;
	}
}
