/**
 * A game's own tests, kept as data beside the game (M100; Trevor, 2026-12-17, picked option B
 * of "Tests that travel with Workshop items"): each game the app bundles, and later each
 * Workshop item, keeps a tests file next to its data file (`werewolf.json` and
 * `werewolf.tests.json`), at the same version. A tests file is data the engine reads, never code
 * it runs, so one downloaded from the Workshop is as safe to run as the item itself.
 *
 * A tests file names the script its tests play on, then lists the tests. A test is:
 * 1. `cast`: the characters in seat order, one seat each (Ana, Ben, Cat, ...), as `scenario`
 *    takes them; left out when no check needs a game (`setup.counts`);
 * 2. `steps`, run in order: what happens (`{ "dies": 3 }`, `steps.ts`), and checks, which ask the
 *    engine a question at that point (`{ "probe": "day.votesNeeded", "is": 4 }`, `probes/`);
 * 3. `source`: where in the game's rules the test comes from, in our words, and `quote`: the
 *    rules' own words, kept in the repo only;
 * 4. `waits`: set while the engine can't pass the test yet, naming the plan ID that owns the gap
 *    (as `it.fails` does in the TypeScript rules tests).
 *
 * A check has one expectation: `is` (equal), `matches` (has these fields, as Vitest's
 * `toMatchObject`) or `includes` (a list with an item that matches).
 */
import { isObject } from '#lib/core/data/validate.ts';
import { PROBES, type ProbeId } from './probes/index.ts';
import { STEPS, type StepId } from './steps.ts';

/** How a check compares the engine's answer with the expected value. */
export const EXPECTATIONS = ['is', 'matches', 'includes'] as const;
export type Expectation = (typeof EXPECTATIONS)[number];

/** Asks the engine one question and says what the answer must be. */
export interface Check {
	probe: ProbeId;
	/** The probe's arguments, as its spec names them (`players`, `night`). */
	args: Record<string, unknown>;
	expect: Expectation;
	value: unknown;
}

/** One thing that happens in the game: a step's id and what it is given. */
export interface Step {
	step: StepId;
	value: unknown;
}

export interface ItemTest {
	name: string;
	source?: string;
	quote?: string;
	waits?: string;
	cast?: string[];
	steps: (Step | Check)[];
}

export interface ItemTestsFile {
	/** The script the tests play on, by its id among the app's own scripts. */
	script: string;
	tests: ItemTest[];
}

export function isCheck(entry: Step | Check): entry is Check {
	return 'probe' in entry;
}

const TEST_KEYS = new Set(['name', 'source', 'quote', 'waits', 'cast', 'steps']);
const TEXT_KEYS = ['source', 'quote', 'waits'] as const;

/** Reads a tests file, with a problem for each part it can't read, saying where it is. */
export function parseItemTests(json: unknown): { file?: ItemTestsFile; problems: string[] } {
	const problems: string[] = [];
	if (!isObject(json)) return { problems: ['a tests file is an object'] };
	for (const key of Object.keys(json)) {
		if (key !== 'script' && key !== 'tests') problems.push(`unknown field "${key}"`);
	}
	if (typeof json.script !== 'string' || json.script === '') {
		problems.push('script: the id of the script the tests play on');
	}
	if (!Array.isArray(json.tests) || json.tests.length === 0) {
		problems.push('tests: a list of at least one test');
		return { problems };
	}
	const names = new Set<string>();
	const tests = json.tests.flatMap((raw, i) => {
		const test = parseTest(raw, `tests[${i}]`, problems);
		if (test && names.has(test.name))
			problems.push(`tests[${i}]: a second test named "${test.name}"`);
		if (test) names.add(test.name);
		return test ? [test] : [];
	});
	if (problems.length > 0) return { problems };
	return { file: { script: json.script as string, tests }, problems };
}

function parseTest(raw: unknown, at: string, problems: string[]): ItemTest | undefined {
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
	const cast = raw.cast;
	if (
		cast !== undefined &&
		(!Array.isArray(cast) || cast.length === 0 || !cast.every((c) => typeof c === 'string'))
	) {
		problems.push(`${at}.cast: a list of character ids, one per seat`);
	}
	const seats = Array.isArray(cast) ? cast.length : 0;
	const steps: (Step | Check)[] = [];
	if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
		problems.push(`${at}.steps: a list of steps and checks`);
	} else {
		raw.steps.forEach((entry, i) => {
			const parsed = parseEntry(entry, `${at}.steps[${i}]`, seats, problems);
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
		...(cast === undefined ? {} : { cast: cast as string[] }),
		steps
	};
}

function parseEntry(
	raw: unknown,
	at: string,
	seats: number,
	problems: string[]
): Step | Check | undefined {
	if (!isObject(raw)) {
		problems.push(`${at}: a step or a check is an object`);
		return undefined;
	}
	if ('probe' in raw) return parseCheck(raw, at, seats, problems);
	const keys = Object.keys(raw);
	const id = keys[0];
	if (keys.length !== 1 || !(id in STEPS)) {
		problems.push(`${at}: one of the steps ${Object.keys(STEPS).join(', ')}, or a check`);
		return undefined;
	}
	if (seats === 0) {
		problems.push(`${at}: a step needs a cast`);
		return undefined;
	}
	const problem = STEPS[id as StepId].check(raw[id], seats);
	if (problem) {
		problems.push(`${at}.${id}: ${problem}`);
		return undefined;
	}
	return { step: id as StepId, value: raw[id] };
}

function parseCheck(
	raw: Record<string, unknown>,
	at: string,
	seats: number,
	problems: string[]
): Check | undefined {
	const id = raw.probe;
	if (typeof id !== 'string' || !(id in PROBES)) {
		problems.push(`${at}.probe: one of ${Object.keys(PROBES).join(', ')}`);
		return undefined;
	}
	const probe = PROBES[id as ProbeId];
	const before = problems.length;
	if (probe.game && seats === 0) problems.push(`${at}: ${id} needs a cast`);
	const expectations = EXPECTATIONS.filter((e) => e in raw);
	if (expectations.length !== 1) problems.push(`${at}: one of is, matches or includes`);
	const args: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(raw)) {
		if (key === 'probe' || (EXPECTATIONS as readonly string[]).includes(key)) continue;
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
	return { probe: id as ProbeId, args, expect, value: raw[expect] };
}

/** What a probe's argument may be. */
export type ArgSpec =
	| { kind: 'players'; optional?: boolean }
	| { kind: 'choice'; of: readonly string[]; optional?: boolean };

function argProblem(spec: ArgSpec, value: unknown): string | undefined {
	switch (spec.kind) {
		case 'players':
			return Number.isInteger(value) && (value as number) > 0 ? undefined : 'a player count';
		case 'choice':
			return spec.of.includes(value as string) ? undefined : `one of ${spec.of.join(', ')}`;
	}
}
