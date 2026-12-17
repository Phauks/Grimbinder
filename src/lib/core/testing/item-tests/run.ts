/**
 * Runs one test of a tests file (`format.ts`) on the engine: seats the cast on the script, runs
 * the steps in order and asks each check's probe at its point. Returns what went wrong, so an
 * empty list is a pass. A step the engine refuses fails the test, naming the step.
 */
import type { GameData, Script } from '#lib/core/data/index.ts';
import { scenario, type Scenario } from '../scenario.ts';
import { meets } from './compare.ts';
import { isCheck, type ItemTest } from './format.ts';
import { PROBES } from './probes/index.ts';
import { STEPS } from './steps.ts';

/** What every test of one tests file plays on. */
export interface ItemTestContext {
	script: Script;
	data: GameData;
	/** The script's load problems, as plain messages. */
	problems: string[];
}

export function runItemTest(test: ItemTest, context: ItemTestContext): string[] {
	let at: Scenario | undefined;
	try {
		at = test.cast ? scenario(test.cast, { script: context.script }) : undefined;
	} catch (error) {
		return [`the cast could not be seated: ${message(error)}`];
	}
	const failures: string[] = [];
	for (const [i, entry] of test.steps.entries()) {
		if (!isCheck(entry)) {
			try {
				at = STEPS[entry.step].run(at!, entry.value);
			} catch (error) {
				return [...failures, `steps[${i}] ${entry.step}: ${message(error)}`];
			}
			continue;
		}
		let actual: unknown;
		try {
			actual = PROBES[entry.probe].run({ ...context, at }, entry.args);
		} catch (error) {
			failures.push(`steps[${i}] ${entry.probe}: ${message(error)}`);
			continue;
		}
		if (!meets(entry.expect, actual, entry.value)) {
			failures.push(
				`steps[${i}] ${entry.probe}: expected it to ${entry.expect} ${JSON.stringify(entry.value)}, got ${JSON.stringify(actual)}`
			);
		}
	}
	return failures;
}

function message(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
