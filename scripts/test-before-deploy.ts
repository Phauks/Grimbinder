/**
 * Runs the core's own tests (the games, rules and engine: src/lib/core) before the build that
 * deploys, so a `main` whose rules are broken never goes live: two pull requests can each pass
 * alone and break it together, and the deploy doesn't wait for GitHub's checks (Trevor,
 * 2026-12-23). Runs at the start of `npm run build` and does nothing outside a Workers Build of
 * `main`. Only these tests: they need no browser, network or git, so nothing but the code
 * can fail them.
 */
import { spawnSync } from 'node:child_process';

export const DEPLOY_TESTS = 'vitest --run --project server --project rules src/lib/core'.split(' ');

/** Whether this build is the one that goes live. */
export const deploys = (env: NodeJS.ProcessEnv) =>
	!!env.WORKERS_CI && env.WORKERS_CI_BRANCH === 'main';

if (process.argv.includes('--run') && deploys(process.env)) {
	const { status } = spawnSync('npx', DEPLOY_TESTS, { stdio: 'inherit' });
	if (status !== 0) {
		console.error('Not deployed: a test of the games and rules failed (above). Fix main first.');
		process.exit(1);
	}
}
