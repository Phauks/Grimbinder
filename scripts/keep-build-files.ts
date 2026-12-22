/**
 * Puts this build's app files in the BUILD_FILES bucket before it deploys, so the version still
 * live elsewhere can hand them out during the changeover (worker/kept-build-files.ts). Runs at
 * the end of `npm run build` and does nothing outside a Workers Build of `main`; `--local` puts
 * them in `wrangler dev`'s own bucket instead.
 *
 * Never fails the build: without the files the app still tries again until the deploy is
 * everywhere (static/boot-failure.js).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INDEX_KEY, type KeptIndex } from '../worker/kept-build-index.ts';
import { BUILD_FILES_BUCKET, buildFiles, packFiles, withBuild } from './lib/build-pack.ts';

const local = process.argv.includes('--local');
const deploys = !!process.env.WORKERS_CI && process.env.WORKERS_CI_BRANCH === 'main';
if (local || deploys) {
	const folder = mkdtempSync(join(tmpdir(), 'build-files-'));
	const file = join(folder, 'object');
	const wrangler = (...args: string[]) =>
		execFileSync('npx', ['wrangler', 'r2', 'object', ...args, local ? '--local' : '--remote'], {
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'pipe']
		});
	const put = (key: string, type: string, bytes: Buffer | string) => {
		writeFileSync(file, bytes);
		wrangler('put', `${BUILD_FILES_BUCKET}/${key}`, '--file', file, '--content-type', type);
	};
	/** The builds kept so far; none before the first. */
	const kept = (): KeptIndex => {
		try {
			wrangler('get', `${BUILD_FILES_BUCKET}/${INDEX_KEY}`, '--file', file);
		} catch (error) {
			if (/key does not exist/i.test(said(error))) return [];
			throw error;
		}
		return JSON.parse(readFileSync(file, 'utf8')) as KeptIndex;
	};
	try {
		const files = buildFiles('build');
		const { bytes, places } = packFiles(files);
		const commit = (process.env.WORKERS_CI_COMMIT_SHA ?? 'local').slice(0, 7);
		const pack = `packs/${new Date().toISOString().replaceAll(/[:.]/g, '-')}-${commit}`;
		put(pack, 'application/octet-stream', bytes);
		const { index, dropped } = withBuild(kept(), { pack, files: places });
		put(INDEX_KEY, 'application/json', JSON.stringify(index));
		for (const old of dropped) wrangler('delete', `${BUILD_FILES_BUCKET}/${old}`);
		console.log(
			`Kept ${files.size} app files (${(bytes.length / 1e6).toFixed(1)} MB) for the changeover; ${index.length} builds kept.`
		);
	} catch (error) {
		console.warn(`The app files were not kept for the changeover: ${said(error)}`);
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
}

/** What Wrangler said when it failed, or the error's own words. */
function said(error: unknown): string {
	const { stdout = '', stderr = '', message = '' } = error as Partial<Record<string, string>>;
	return `${stdout}${stderr}`.trim() || message;
}
