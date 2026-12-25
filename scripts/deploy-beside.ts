/**
 * Deploys the Workers beside the app (`BESIDE`) before it: the shared data Worker, and the backup
 * maintenance page. Each only when its code or config differs from what is live. About half of all
 * merges leave the data Worker as it was (Trevor, 2026-12-23), so it no longer has a Workers Build
 * of its own: this runs at the end of `npm run build` in the app's, and does nothing outside a
 * Workers Build of `main`. `--dry-run` only prints their marks.
 *
 * Each deploy is tagged with a mark of its bundle, which the next build compares. A live version
 * without one, or that can't be read, is deployed over. A failed deploy of one the app needs fails
 * the build, so the app never goes live ahead of the server it asks.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	BESIDE,
	besideEnvironment,
	bundleMark,
	liveVersion,
	versionMark
} from './lib/beside-deploy.ts';
import { deploys } from './test-before-deploy.ts';

const dryRun = process.argv.includes('--dry-run');

function deploy(config: string): void {
	const wrangler = (args: string[], output: 'pipe' | 'inherit' = 'pipe') =>
		execFileSync('npx', ['wrangler', ...args, '-c', config], {
			encoding: 'utf8',
			stdio: ['ignore', output, 'inherit'],
			env: besideEnvironment(process.env)
		});

	/** The live version's mark; none when it has none or can't be read. */
	function liveMark(): string | undefined {
		try {
			const version = liveVersion(wrangler(['deployments', 'status', '--json']));
			return version && versionMark(wrangler(['versions', 'view', version, '--json']));
		} catch (error) {
			console.warn(`${config}: the live mark couldn't be read: ${String(error)}`);
			return undefined;
		}
	}

	const folder = mkdtempSync(join(tmpdir(), 'beside-'));
	try {
		wrangler(['deploy', '--dry-run', '--outdir', folder]);
		const mark = bundleMark(folder, readFileSync(config, 'utf8'));
		if (dryRun) console.log(`${config}: ${mark}`);
		else if (liveMark() === mark) console.log(`${config}: unchanged (${mark}), not deployed.`);
		else wrangler(['deploy', '--tag', mark], 'inherit');
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
}

if (dryRun || deploys(process.env)) {
	for (const { config, needed } of BESIDE) {
		try {
			deploy(config);
		} catch (error) {
			if (needed || dryRun) throw error;
			console.warn(`${config}: not deployed, and the app goes on without it: ${String(error)}`);
		}
	}
}
