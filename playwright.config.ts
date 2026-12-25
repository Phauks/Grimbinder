import { defineConfig, devices } from '@playwright/test';
import { chromiumPath } from './scripts/lib/chromium-path.ts';

// Touch-first (ROADMAP.md Phase 0): every e2e test runs on an emulated phone and tablet, except
// rule checks (Trevor, 2026-12-17: run e2e tests that only check a game rule on the phone only).
// What a rule decides doesn't change with the screen, and the rule itself is unit tested, so these
// files, and tests tagged `@rule-check`, run once to keep CI short. A rule check that is new goes
// in the game's tests file instead (CLAUDE.md, M100). Data checks (Trevor, 2026-12-18: tests whose
// screen size doesn't matter run on the phone only) are the same for what is stored, synced or sent
// between devices: `DATA_CHECK_FILES` and the `@data-check` tag. A test of a layout or a flow keeps
// both projects.
const executablePath = chromiumPath();
const PORT = Number(process.env.E2E_PORT) || 8787;

/** Files that only check what rules decide, run on the phone alone. */
const RULE_CHECK_FILES = [
	'acts-twice.e2e.ts',
	'character-changes.e2e.ts',
	'fake-team.e2e.ts',
	'fang-gu-jump.e2e.ts',
	'if-chosen.e2e.ts',
	'jinxes.e2e.ts',
	'lunatic.e2e.ts',
	'madness.e2e.ts',
	'not-in-play.e2e.ts',
	'philosopher.e2e.ts',
	'wiki-gap-controls.e2e.ts',
	'zenomancer.e2e.ts',
	'savant.e2e.ts',
	'poisoned-info.e2e.ts',
	'bounty-hunter-setup.e2e.ts',
	'lord-of-typhon-setup.e2e.ts',
	'puzzlemaster-drunk.e2e.ts',
	'night-walk-own-wake.e2e.ts',
	'neighbour-reminders.e2e.ts',
	'show-records.e2e.ts',
	'fabled-abilities.e2e.ts',
	'claims.e2e.ts',
	'show-grimoire.e2e.ts'
];

/** Files that only check what is stored, synced or sent between devices, run on the phone alone. */
const DATA_CHECK_FILES = [
	'account-keys.e2e.ts',
	'payments.e2e.ts',
	'library-sync.e2e.ts',
	'games-sync.e2e.ts',
	'library-items-sync.e2e.ts',
	'media-sync.e2e.ts',
	'item-tests.e2e.ts',
	'role-privacy.e2e.ts',
	'script-rating.e2e.ts',
	'feedback-account.e2e.ts',
	'back-to-town-push.e2e.ts',
	'invite-push.e2e.ts',
	'report-offline.e2e.ts',
	'game-result.e2e.ts',
	'room-names.e2e.ts',
	'no-official-data.e2e.ts'
];
export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	// Tests, not files, are spread over workers and CI shards: grimoire.e2e.ts alone is
	// several minutes of tests, which kept one worker busy while the others sat idle.
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	// CI's machines have 4 cores, where Playwright's default is half: 3 ran the Scripts area in 15
	// minutes instead of 20, and 4 were no faster but timed out more often (2026-12-22).
	workers: process.env.CI ? 3 : undefined,
	// A phone that opens the app in a fresh context loads it cold, about 880 module files
	// through the one local server; on a busy runner its first paint took 7 to 8 s, past the
	// default 5 s an expect waits, while the rest of the test was fine.
	expect: { timeout: 10_000 },
	// The JSON report feeds the flaky-test list in the CI job summary (scripts/flaky-summary.ts).
	reporter: process.env.CI
		? [
				['github'],
				['html', { open: 'never' }],
				['json', { outputFile: 'test-results/results.json' }]
			]
		: 'list',
	use: {
		// Every test runs as a device with Reduce motion on, so the app's animations are off
		// (ui/animations.svelte.ts) and taps don't wait for things to stop moving: grimoire-day on
		// the tablet took 158 s instead of 205 s (Trevor, 2026-12-18: animation tests keep them).
		// A test of an animation turns them back on with `withMotion` (e2e/motion.ts).
		reducedMotion: 'reduce',
		// No service worker unless a test asks for one (test.use({ serviceWorkers: 'allow' })):
		// each new phone or tablet context installed it and stored the whole offline copy,
		// about 1,300 files, through the one local server while the test ran. A joining phone's
		// first screen then took 7 to 8 s, and room.e2e.ts on the phone ran 3.9 min, not 3.2.
		serviceWorkers: 'block',
		baseURL: `http://localhost:${PORT}`,
		launchOptions: { executablePath },
		// Recording a trace costs every test about a sixth of its time (grimoire-day on the tablet:
		// 2.9 min without, 3.4 min with, 2026-12-17), and on CI pushed tablet tests past their 30 s.
		// CI records only the retry of a failed test; a test that failed first keeps its
		// screenshot and error context. Local runs, with no retries, keep a failed test's trace.
		trace: process.env.CI ? 'on-first-retry' : 'retain-on-failure',
		screenshot: 'only-on-failure',
		// Every test's phone has said yes to the Storyteller's sounds, so the join question
		// (features/sound/storyteller-sounds.svelte.ts) doesn't cover the screen;
		// e2e/storyteller-sounds.e2e.ts starts with no answer to test the question itself.
		storageState: {
			cookies: [],
			origins: [
				{
					origin: `http://localhost:${PORT}`,
					localStorage: [{ name: 'grim-games:storyteller-sounds:v1', value: 'on' }]
				}
			]
		}
	},
	projects: [
		// Chromium emulations of an iPhone and an Android tablet keep CI to one browser.
		{ name: 'phone', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
		{
			name: 'tablet',
			use: { ...devices['Galaxy Tab S4'], browserName: 'chromium' },
			testIgnore: [...RULE_CHECK_FILES, ...DATA_CHECK_FILES].map((file) => `**/${file}`),
			grepInvert: /@rule-check|@data-check/
		}
	],
	// Runs the real Worker (static assets + /api + Durable Object) under workerd.
	webServer: {
		// SHARE_LIMITS:off: every test shares one address, so a full run would trip the
		// rate limits on share codes and rooms (worker/rate-limits.ts) and fail whichever test came next.
		// OTHER_SITES:off: the Worker never asks BotC Scripts and the other script sites, which
		// refuse CI machines; tests that need their answers fake them with page.route.
		// ADMIN_EMAILS: admins from the start, as Trevor is in Cloudflare (e2e/reports.e2e.ts).
		// ADMINS_TRUST_PREVIEW_SIGN_IN: admin accounts count although local sign-in shows its code.
		// PAYMENT_PROVIDER: the pretend one, which takes no money (worker/payments/adapters/practice.ts).
		// STREAM_VIEW: streaming a game, as on test builds (e2e/streaming.e2e.ts).
		// quiet-server-log: leaves out workerd's report of each browser that hung up mid-reply.
		// --local: nothing of Cloudflare's own, which would need signing in to start at all.
		// Both configs: the app's DATA binding needs the shared data Worker running beside it.
		command: `npm run build && npx wrangler dev --local -c wrangler.jsonc -c wrangler.data.jsonc --port ${PORT} --ip 127.0.0.1 --var STREAM_VIEW:on --var SHARE_LIMITS:off --var OTHER_SITES:off --var ADMIN_EMAILS:phone-admin-1@example.com,phone-admin-2@example.com,phone-admin-3@example.com,phone-admin-4@example.com,phone-admin-5@example.com,phone-admin-6@example.com,phone-admin-7@example.com,phone-admin-8@example.com,phone-admin-9@example.com,phone-admin-10@example.com,phone-admin-11@example.com,phone-admin-12@example.com,phone-admin-13@example.com,tablet-admin-1@example.com,tablet-admin-2@example.com,tablet-admin-3@example.com,tablet-admin-4@example.com,tablet-admin-5@example.com,tablet-admin-6@example.com,tablet-admin-7@example.com,tablet-admin-8@example.com,tablet-admin-9@example.com,tablet-admin-10@example.com,tablet-admin-11@example.com,tablet-admin-12@example.com,tablet-admin-13@example.com,phone-admin-14@example.com,phone-admin-15@example.com,phone-admin-16@example.com,phone-admin-17@example.com,tablet-admin-14@example.com,tablet-admin-15@example.com,tablet-admin-16@example.com,tablet-admin-17@example.com,phone-admin-18@example.com,tablet-admin-18@example.com,phone-admin-19@example.com,tablet-admin-19@example.com,phone-admin-20@example.com,tablet-admin-20@example.com,phone-admin-21@example.com,tablet-admin-21@example.com --var ADMINS_TRUST_PREVIEW_SIGN_IN:on --var PAYMENT_PROVIDER:practice-test 2>&1 | node scripts/quiet-server-log.ts --run`,
		url: `http://localhost:${PORT}/api/health`,
		reuseExistingServer: !process.env.CI,
		timeout: 180_000
	}
});
