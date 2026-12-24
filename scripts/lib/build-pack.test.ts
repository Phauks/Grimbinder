import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { BUILD_FILES_BUCKET, BUILDS_KEPT, buildFiles, packFiles, withBuild } from './build-pack.ts';

it('packs the hashed files a page asks for, by address, and neither source maps nor the captions runtime', () => {
	const build = mkdtempSync(join(tmpdir(), 'build-'));
	const chunks = join(build, '_app', 'immutable', 'chunks');
	mkdirSync(chunks, { recursive: true });
	writeFileSync(join(chunks, 'a.js'), 'één');
	writeFileSync(join(chunks, 'b.css'), 'b{}');
	writeFileSync(join(chunks, 'a.js.map'), '{}');
	writeFileSync(join(chunks, 'ort-wasm-simd-threaded.abc.wasm'), 'wasm');
	writeFileSync(join(build, 'index.html'), 'page');

	const { bytes, places } = packFiles(buildFiles(build));
	const read = (path: string) => {
		const [start, length] = places[path]!;
		return bytes.subarray(start, start + length).toString();
	};
	expect(Object.keys(places).toSorted()).toEqual(['chunks/a.js', 'chunks/b.css']);
	expect(read('chunks/a.js')).toBe('één');
	expect(read('chunks/b.css')).toBe('b{}');
});

it('keeps the newest builds, newest first, and names the packs to delete', () => {
	const index = Array.from({ length: BUILDS_KEPT }, (_, i) => ({ pack: `packs/${i}`, files: {} }));
	const next = withBuild(index, { pack: 'packs/new', files: {} });
	expect(next.index).toHaveLength(BUILDS_KEPT);
	expect(next.index[0]!.pack).toBe('packs/new');
	expect(next.dropped).toEqual([`packs/${BUILDS_KEPT - 1}`]);
});

it('names the bucket the Worker is given', () => {
	expect(readFileSync('wrangler.jsonc', 'utf8')).toContain(
		`"bucket_name": "${BUILD_FILES_BUCKET}"`
	);
});
