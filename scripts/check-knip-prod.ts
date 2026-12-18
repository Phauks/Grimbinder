/**
 * Lint: the app's code uses everything it exports (review H5, 2026-11-10). `knip` alone counts
 * tests as entries, so an export only a test uses passes; `knip --production` looks at the app
 * alone (the `!` entries and project files in `knip.jsonc`; test helpers are left out there).
 * Code only tests reach is either dead in the app or a seam the app should use.
 *
 * TESTS_ONLY_TODO lists what reached only tests when this lint started. It only shrinks: a new
 * entry fails the lint (use it in the app, or delete it and test what the app uses). An entry
 * the app now uses, or that is gone, is only reported, so PRs running in parallel never break
 * each other's lint on beta. Run by `npm run lint`.
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * Files and exports only tests used on 2026-11-11 (`file` or `file: export`); only shrinks. The
 * three night-info checks joined on 2026-12-17, when the Day spike that used them was deleted
 * (Trevor's pick): seams the night steps should use.
 */
export const TESTS_ONLY_TODO: readonly string[] = [
	'src/lib/core/achievements/engine.ts: earned',
	'src/lib/core/achievements/engine.ts: progress',
	'src/lib/core/achievements/engine.ts: unlockedOptions',
	'src/lib/core/achievements/points.ts: balance',
	'src/lib/core/achievements/points.ts: pointsEarned',
	'src/lib/core/data/game-data.ts: checkScriptSchema',
	'src/lib/core/modes/builder.ts: issuesAt',
	'src/lib/core/modes/builder.ts: knownType',
	'src/lib/core/rules/day/day-timer.ts: dayTimers.reset',
	'src/lib/core/rules/game-clock.ts: gameClock.formatGameLength',
	'src/lib/core/rules/game-clock.ts: gameClock.gameLength',
	'src/lib/core/rules/jinxes/jinxes.ts: jinxedWith',
	'src/lib/core/rules/night/info/answers.ts: answerCauses',
	'src/lib/core/rules/night/info/picker.ts: isAllowed',
	'src/lib/core/rules/night/info/picker.ts: truthfulFirst',
	'src/lib/core/rules/night/info-token-characters.ts: filledInfoToken',
	'src/lib/core/rules/night/night-text.ts: SHOW_DIFFERS_FROM_SOURCE',
	'src/lib/core/rules/night/night-text.ts: placeholderProblems',
	'src/lib/core/rules/reminders/reminder-targets.ts: reminderTargets',
	'src/lib/core/rules/savant/savant.ts: pairFits',
	'src/lib/core/rules/setup/setup-reminders.ts: placeableSetupReminders',
	'src/lib/features/board/reminders.ts: canAddCopy',
	'src/lib/features/offline/chunk-renames.ts: describeChunks',
	'src/lib/features/test-room/game.ts: playGame',
	'src/lib/ui/icons/catalogue.ts: catalogueIconIds',
	'src/lib/ui/icons/catalogue.ts: defaultIconIds',
	'src/lib/ui/nested-flush/FlushingChild.svelte',
	'src/lib/ui/nested-flush/NestedFlush.svelte',
	'src/lib/ui/nested-flush/shared.svelte.ts'
];

interface KnipIssue {
	file: string;
	files?: { name: string }[];
	exports?: { name: string; namespace?: string }[];
}

/** Each unused file, and each unused export as `file: name`, from knip's JSON report. */
export function findings(report: { issues: KnipIssue[] }): string[] {
	return report.issues
		.flatMap((i) => [
			...(i.files ?? []).map(() => i.file),
			...(i.exports ?? []).map((e) => `${i.file}: ${e.namespace ? `${e.namespace}.` : ''}${e.name}`)
		])
		.sort();
}

/** What is new (fails) and what the list can lose (reported only). */
export function compare(found: readonly string[], todo: readonly string[] = TESTS_ONLY_TODO) {
	return {
		added: found.filter((f) => !todo.includes(f)),
		gone: todo.filter((t) => !found.includes(t))
	};
}

if (process.argv.includes('--run')) {
	const root = fileURLToPath(new URL('..', import.meta.url));
	let out: string;
	try {
		out = execFileSync('npx', ['knip', '--production', '--no-progress', '--reporter', 'json'], {
			cwd: root,
			encoding: 'utf8',
			maxBuffer: 64 * 1024 * 1024
		});
	} catch (error) {
		// knip exits 1 when it reports anything; the report is still on stdout.
		out = (error as { stdout?: string }).stdout ?? '';
		if (!out) throw error;
	}
	const { added, gone } = compare(findings(JSON.parse(out) as { issues: KnipIssue[] }));
	for (const g of gone)
		console.log(`${g}: the app uses it now, or it is gone; take it off TESTS_ONLY_TODO.`);
	for (const a of added)
		console.error(
			`${a}: only tests use it. Use it in the app, or delete it and test what the app uses.`
		);
	if (added.length) process.exit(1);
}
