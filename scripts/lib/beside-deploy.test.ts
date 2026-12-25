import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bundleMark, besideEnvironment, liveVersion, versionMark } from './beside-deploy.ts';

/** A folder as `wrangler deploy --dry-run --outdir` writes it. */
function bundle(code: string, { wasm = 'w', note = 'now' } = {}): string {
	const folder = mkdtempSync(join(tmpdir(), 'bundle-'));
	writeFileSync(join(folder, 'data-service.js'), code);
	writeFileSync(join(folder, 'data-service.js.map'), folder);
	writeFileSync(join(folder, 'README.md'), note);
	mkdirSync(join(folder, 'assets'));
	writeFileSync(join(folder, 'assets', 'a.wasm'), wasm);
	return folder;
}

describe('a Worker beside the app is deployed when what it is made of changed', () => {
	const mark = bundleMark(bundle('code'), 'config');

	it('has one mark for the same code and config, whenever and wherever it was bundled', () => {
		expect(bundleMark(bundle('code', { note: 'later' }), 'config')).toBe(mark);
	});

	it('has another for other code, another file or other config', () => {
		const others = [
			bundleMark(bundle('other'), 'config'),
			bundleMark(bundle('code', { wasm: 'x' }), 'config'),
			bundleMark(bundle('code'), 'other')
		];
		expect(new Set([mark, ...others]).size).toBe(4);
	});

	it('refuses an empty bundle rather than calling it unchanged', () => {
		expect(() => bundleMark(mkdtempSync(join(tmpdir(), 'empty-')), 'config')).toThrow();
	});

	it("reads the live version's mark, and has none for a rollout or an untagged version", () => {
		const live = (...ids: string[]) =>
			JSON.stringify({ versions: ids.map((id) => ({ version_id: id, percentage: 50 })) });
		expect(liveVersion(live('v1'))).toBe('v1');
		expect(liveVersion(live('v1', 'v2'))).toBeUndefined();
		expect(versionMark(JSON.stringify({ annotations: { 'workers/tag': mark } }))).toBe(mark);
		expect(versionMark(JSON.stringify({ annotations: {} }))).toBeUndefined();
	});
});

it("never deploys another Worker under the app's name", () => {
	// Set by Workers Builds to the Worker a build belongs to, and obeyed over the config's name.
	const env = { WRANGLER_CI_OVERRIDE_NAME: 'app', WRANGLER_CI_MATCH_TAG: 't', PATH: '/bin' };
	expect(besideEnvironment(env)).toEqual({ PATH: '/bin' });
});
