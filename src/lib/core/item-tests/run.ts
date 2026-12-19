/**
 * Runs one test of a tests file (`format.ts`) on the engine: seats the cast on the script, runs
 * the steps in order and asks each check's probe at its point. Returns what went wrong, so an
 * empty list is a pass. A step the engine refuses fails the test, naming the step.
 */
import type { GameData, Script } from '#lib/core/data/index.ts';
import { characterLookup } from '#lib/core/model/characters.ts';
import { castScenario, type Scenario } from './table.ts';
import { meets } from './compare.ts';
import { isCheck, type ItemTest, type ItemTestsFile, type TestScript } from './format.ts';
import type { ArgSpec } from './format.ts';
import { PROBES } from './probes/index.ts';
import { answerSeats, expectedSeats, withSeatIds } from './seats.ts';
import { STEPS } from './steps.ts';

/** What every test of one tests file plays on. */
export interface ItemTestContext {
	script: Script;
	data: GameData;
	/** The script's load problems, as plain messages. */
	problems: string[];
}

/** One thing that went wrong: the step or check it was at (none for the cast), and what. */
export interface TestFailure {
	step?: number;
	message: string;
	/** A check's answer, with seats as "@2", when it was not what the check expects. */
	got?: unknown;
}

/** What a test came to: it passed, it failed, or it waits on the engine and still fails. */
export type TestOutcome = 'pass' | 'fail' | 'waits';

export interface TestResult {
	name: string;
	outcome: TestOutcome;
	failures: TestFailure[];
}

/** Every test of a tests file, each on the context its script names. */
export function runTestsFile(
	file: ItemTestsFile,
	contextOf: (script: TestScript | undefined) => ItemTestContext
): TestResult[] {
	return file.tests.map((test) => {
		let failures: TestFailure[];
		try {
			failures = testFailures(test, contextOf(test.script ?? file.script));
		} catch (error) {
			failures = [{ message: message(error) }];
		}
		const outcome: TestOutcome =
			failures.length === 0 ? 'pass' : test.waits === undefined ? 'fail' : 'waits';
		return { name: test.name, outcome, failures };
	});
}

function testFailures(test: ItemTest, context: ItemTestContext): TestFailure[] {
	let at: Scenario | undefined;
	try {
		at = test.cast
			? castScenario(test.cast, context.script, characterLookup(context.data, context.script))
			: undefined;
	} catch (error) {
		return [{ message: `the cast could not be seated: ${message(error)}` }];
	}
	const failures: TestFailure[] = [];
	let warnings: string[] = [];
	for (const [i, entry] of test.steps.entries()) {
		if (!isCheck(entry)) {
			try {
				at = STEPS[entry.step].run(at!, entry.value);
				warnings = warningCodes(at);
			} catch (error) {
				return [...failures, { step: i, message: `steps[${i}] ${entry.step}: ${message(error)}` }];
			}
			continue;
		}
		const probe = PROBES[entry.probe];
		let actual: unknown;
		let expected: unknown;
		try {
			const args = Object.fromEntries(
				Object.entries(entry.args).map(([k, v]) => [k, resolveArg(probe.args[k], v, at)])
			);
			const answer = answerSeats(probe.run({ ...context, at, warnings }, args), at);
			actual = entry.at === undefined ? answer : partAt(answer, entry.at, at);
			expected = expectedSeats(entry.value, at);
		} catch (error) {
			failures.push({ step: i, message: `steps[${i}] ${entry.probe}: ${message(error)}` });
			continue;
		}
		if (meets(entry.expect, actual, expected) === Boolean(entry.not)) {
			const expectation = `${entry.not ? 'not ' : ''}${entry.expect}`;
			failures.push({
				step: i,
				message: `steps[${i}] ${entry.probe}: expected it to ${expectation} ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
				got: actual
			});
		}
	}
	return failures;
}

/** A seat argument as its seat id, an `any` argument with its "@seat" texts as seat ids. */
function resolveArg(spec: ArgSpec, value: unknown, at: Scenario | undefined): unknown {
	const seat = (ref: unknown) => {
		if (!at) throw new Error('a seat argument needs a cast');
		return at.seat(ref as number | string);
	};
	switch (spec.kind) {
		case 'seat':
			return seat(value);
		case 'seats':
			return (value as unknown[]).map(seat);
		case 'any':
			return withSeatIds(value, at);
		default:
			return value;
	}
}

/** The part of an answer at a path; a seat in the path as "@2" or "@imp". */
function partAt(answer: unknown, path: string, at: Scenario | undefined): unknown {
	return path.split('.').reduce<unknown>((value, part) => {
		const key = expectedSeats(part, at) as string;
		if (typeof value !== 'object' || value === null) return null;
		if (Array.isArray(value) && /^-\d+$/.test(key)) return value.at(Number(key)) ?? null;
		return (value as Record<string, unknown>)[key] ?? null;
	}, answer);
}

/** The warning codes the engine gave for the scenario's last command. */
function warningCodes(at: Scenario): string[] {
	const { warnings } = at.session as { warnings?: { code: string }[] };
	return (warnings ?? []).map((w) => w.code);
}

function message(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
