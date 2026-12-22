/**
 * Runs one test of a tests file (`format.ts`) on the engine: seats the cast on the script, runs
 * the steps in order and asks each check's probe at its point. Returns what went wrong, so an
 * empty list is a pass. A step the engine refuses fails the test, naming the step.
 */
import type { GameData, Script } from '#lib/core/data/index.ts';
import { characterLookup } from '#lib/core/model/characters.ts';
import { castScenario, type Scenario } from './table.ts';
import { meets } from './compare.ts';
import {
	isCheck,
	type ArgSpec,
	type Check,
	type ItemTest,
	type ItemTestsFile,
	type Step,
	type TestScript
} from './format.ts';
import { PROBES, type ProbeId } from './probes/index.ts';
import { answerSeats, expectedSeats, withSeatIds } from './seats.ts';
import { STEPS, type StepId } from './steps.ts';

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

/**
 * How one kind of game plays a test: `At` is its game so far. A board game's is made from the
 * script (`boardEngine`); a game of elections has its own (`elections.ts`).
 */
export interface TestEngine<At, S extends string, P extends string> {
	/** The game with the test's cast seated. */
	seat(cast: string[]): At;
	/** What happens next; throws when the engine refuses it. */
	step(at: At, step: Step<S>): At;
	/** The engine's answer to a check's question, its seats written as a tests file writes them. */
	ask(at: At | undefined, check: Check<P>): unknown;
	/** An expected value or a path's part, with the seats it names written the same way. */
	expected(value: unknown, at: At | undefined): unknown;
}

/** Every test of a tests file, each on the context its script names. */
export function runTestsFile(
	file: ItemTestsFile,
	contextOf: (script: TestScript | undefined) => ItemTestContext
): TestResult[] {
	return runTests(file, (test) => boardEngine(contextOf(test.script ?? file.script)));
}

/** Every test of a tests file, each on the engine it plays on. */
export function runTests<At, S extends string, P extends string>(
	file: ItemTestsFile<S, P>,
	engineOf: (test: ItemTest<S, P>) => TestEngine<At, S, P>
): TestResult[] {
	return file.tests.map((test) => {
		let failures: TestFailure[];
		try {
			failures = testFailures(test, engineOf(test));
		} catch (error) {
			failures = [{ message: message(error) }];
		}
		const outcome: TestOutcome =
			failures.length === 0 ? 'pass' : test.waits === undefined ? 'fail' : 'waits';
		return { name: test.name, outcome, failures };
	});
}

function testFailures<At, S extends string, P extends string>(
	test: ItemTest<S, P>,
	engine: TestEngine<At, S, P>
): TestFailure[] {
	let at: At | undefined;
	try {
		at = test.cast ? engine.seat(test.cast) : undefined;
	} catch (error) {
		return [{ message: `the cast could not be seated: ${message(error)}` }];
	}
	const failures: TestFailure[] = [];
	for (const [i, entry] of test.steps.entries()) {
		if (!isCheck(entry)) {
			try {
				at = engine.step(at!, entry);
			} catch (error) {
				return [...failures, { step: i, message: `steps[${i}] ${entry.step}: ${message(error)}` }];
			}
			continue;
		}
		let actual: unknown;
		let expected: unknown;
		try {
			const answer = engine.ask(at, entry);
			actual =
				entry.at === undefined
					? answer
					: partAt(answer, entry.at, (part) => String(engine.expected(part, at)));
			expected = engine.expected(entry.value, at);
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

/** A game on the board, played on the script of `context`. */
function boardEngine(context: ItemTestContext): TestEngine<Scenario, StepId, ProbeId> {
	let warnings: string[] = [];
	return {
		seat: (cast) =>
			castScenario(cast, context.script, characterLookup(context.data, context.script)),
		step(at, { step, value }) {
			const next = STEPS[step].run(at, value);
			warnings = warningCodes(next);
			return next;
		},
		ask(at, check) {
			const probe = PROBES[check.probe];
			const args = Object.fromEntries(
				Object.entries(check.args).map(([k, v]) => [k, resolveArg(probe.args[k], v, at)])
			);
			return answerSeats(probe.run({ ...context, at, warnings }, args), at);
		},
		expected: expectedSeats
	};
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

/** The part of an answer at a path, each step of it read by `key` (a seat as "@2" or "@imp"). */
function partAt(answer: unknown, path: string, key: (part: string) => string): unknown {
	return path.split('.').reduce<unknown>((value, part) => {
		const k = key(part);
		if (typeof value !== 'object' || value === null) return null;
		if (Array.isArray(value) && /^-\d+$/.test(k)) return value.at(Number(k)) ?? null;
		return (value as Record<string, unknown>)[k] ?? null;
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
