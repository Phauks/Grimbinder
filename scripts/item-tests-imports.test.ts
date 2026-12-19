import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

// A bundled game's tests file (`*.tests.json`, src/lib/core/item-tests/format.ts) is read only
// by src/lib/core/testing/item-tests/ (and named by other tests), so no tests file reaches the
// app's build or the files the service worker precaches (M100). The app runs only the tests of
// the file in the Game designer.
it('only the item tests runner reads a tests file', () => {
	const root = path.resolve(import.meta.dirname, '..');
	const runner = path.join('src', 'lib', 'core', 'testing', 'item-tests') + path.sep;
	const readers = readdirSync(path.join(root, 'src'), { recursive: true, encoding: 'utf8' })
		.map((file) => path.join('src', file))
		.filter((file) => /\.(ts|svelte|js)$/.test(file) && !/\.test\.ts$/.test(file))
		.filter((file) => !file.startsWith(runner))
		// A tests file's path in quotes, as an import or a glob takes it; a comment may name one.
		.filter((file) =>
			/['"][^'"\n]*\.tests\.json['"]/.test(readFileSync(path.join(root, file), 'utf8'))
		);
	expect(readers).toEqual([]);
});
