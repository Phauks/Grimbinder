import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

// A game's tests file (`*.tests.json`, src/lib/core/testing/item-tests/format.ts) is read only by
// the tests runner in src/lib/core/testing/ (and named by other tests), so no tests file reaches
// the app's build or the files the service worker precaches (M100).
it('only the item tests runner reads a tests file', () => {
	const root = path.resolve(import.meta.dirname, '..');
	const runner = path.join('src', 'lib', 'core', 'testing', 'item-tests') + path.sep;
	const readers = readdirSync(path.join(root, 'src'), { recursive: true, encoding: 'utf8' })
		.map((file) => path.join('src', file))
		.filter((file) => /\.(ts|svelte|js)$/.test(file) && !/\.test\.ts$/.test(file))
		.filter((file) => !file.startsWith(runner))
		.filter((file) => readFileSync(path.join(root, file), 'utf8').includes('.tests.json'));
	expect(readers).toEqual([]);
});
