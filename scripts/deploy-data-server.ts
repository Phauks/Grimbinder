/**
 * Deploys the shared data Worker (wrangler.data.jsonc) before the app, when its code or config
 * differs from what is live. About half of all merges leave it as it was (Trevor, 2026-12-23), so
 * it no longer has a Workers Build of its own: this runs at the end of `npm run build` in the
 * app's, and does nothing outside a Workers Build of `main`. `--dry-run` only prints its mark.
 *
 * Each deploy is tagged with a mark of its bundle, which the next build compares. A live version
 * without one, or that can't be read, is deployed over. A failed deploy fails the build, so the
 * app never goes live ahead of the server it needs.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	bundleMark,
	DATA_CONFIG,
	dataEnvironment,
	liveVersion,
	versionMark
} from './lib/data-server.ts';

const dryRun = process.argv.includes('--dry-run');
const deploys = !!process.env.WORKERS_CI && process.env.WORKERS_CI_BRANCH === 'main';

const wrangler = (args: string[], output: 'pipe' | 'inherit' = 'pipe') =>
	execFileSync('npx', ['wrangler', ...args, '-c', DATA_CONFIG], {
		encoding: 'utf8',
		stdio: ['ignore', output, 'inherit'],
		env: dataEnvironment(process.env)
	});

/** The live version's mark; none when it has none or can't be read. */
function liveMark(): string | undefined {
	try {
		const version = liveVersion(wrangler(['deployments', 'status', '--json']));
		return version && versionMark(wrangler(['versions', 'view', version, '--json']));
	} catch (error) {
		console.warn(`The live data server's mark couldn't be read: ${String(error)}`);
		return undefined;
	}
}

if (dryRun || deploys) {
	const folder = mkdtempSync(join(tmpdir(), 'data-server-'));
	try {
		wrangler(['deploy', '--dry-run', '--outdir', folder]);
		const mark = bundleMark(folder, readFileSync(DATA_CONFIG, 'utf8'));
		if (dryRun) console.log(`Data server ${mark}`);
		else if (liveMark() === mark) console.log(`Data server unchanged (${mark}): not deployed.`);
		else wrangler(['deploy', '--tag', mark], 'inherit');
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
}
