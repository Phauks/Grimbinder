/**
 * Coverage gate for the characters' tests files (M100), run by `npm run lint`.
 *
 * Fails when an official character in static/data/roles.json has no tests file
 * (`src/lib/core/data/rules/<id>.tests.json`) with a test of its own citing its wiki page, when
 * a jinx in jinxes.json has no test naming it, when a tests file or jinx test is left over for
 * a character or jinx that no longer exists, or when a `:reminder:` in TPI's night text has no
 * explicit token mapping (each rules file's `reminderPlaceholders`). Prints how many tests are
 * written but waiting on the engine (`waits`).
 *
 * `npm run check:rules-coverage -- --gaps` prints every waiting test grouped by the plan ID
 * that owns its gap, so the gap list lives in the tests, not in a hand-kept file.
 *
 * Fix a missing file with `npm run scaffold:rules-tests`.
 */
import { placeholderProblems } from '../src/lib/core/testing/night-text-check.ts';
import { readGameData, readItemTestFiles } from './lib/game-data-files.ts';
import { checkCoverage, gapCounts, ITEM_TESTS_DIR, renderGapList } from './lib/rules-tests.ts';

const data = readGameData();
const itemTests = readItemTestFiles(ITEM_TESTS_DIR);

if (process.argv.includes('--gaps')) {
	console.log(renderGapList(itemTests));
	process.exit(0);
}

const report = checkCoverage({ characters: data.characters, jinxes: data.jinxes.all, itemTests });

console.log(
	[
		`Rules test coverage:`,
		`  characters: ${report.characterFiles}/${data.characters.length} tests files, ` +
			`${report.charactersDone} with no test waiting, ${report.characterWaits} waiting`,
		`  jinxes:     ${report.jinxesTested}/${data.jinxes.all.length} tested, ` +
			`${report.jinxesDone} with no test waiting, ${report.jinxWaits} waiting`,
		`  by plan ID: ${gapCounts(itemTests.values())}`
	].join('\n')
);

// Every `:reminder:` in TPI's night text says which token it means (`reminderPlaceholders`).
report.problems.push(...placeholderProblems(data.characters));

if (report.problems.length) {
	console.error(`\n${report.problems.join('\n')}`);
	console.error(
		`\n${report.problems.length} rules coverage problem(s). Run \`npm run scaffold:rules-tests\` ` +
			`to add missing tests; delete tests for characters or jinxes TPI removed.`
	);
	process.exit(1);
}
