import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/** These work on names they were given or listed, already placed. */
const BY_NAME = new Set([
	'src/lib/ui/storage-places.ts',
	'src/lib/ui/storage-slot.ts',
	'src/lib/ui/stored.ts',
	'src/lib/features/settings/data/storage-items.ts'
]);
const DIRECT =
	/localStorage\??\s*\.(getItem|setItem|removeItem)\(|(indexedDB|factory)\.open\((?!this\.name)/;

/**
 * Several accounts can be signed in on a device (Trevor, 2026-12-23), each with its own things:
 * a key or database opened by its plain name would show one account's to another.
 */
it("opens every key and database in the account's own place", () => {
	const bare = readdirSync('src', { recursive: true, encoding: 'utf8' })
		.map((path) => join('src', path))
		.filter((path) => /\.(ts|svelte)$/.test(path) && !/\.test\.ts$/.test(path))
		.filter((path) => !BY_NAME.has(path))
		.flatMap((path) => {
			const lines = readFileSync(path, 'utf8').split('\n');
			return lines.flatMap((line, i) =>
				DIRECT.test(line) && !/inPlace\(/.test(line + (lines[i + 1] ?? ''))
					? [`${path}:${i + 1}`]
					: []
			);
		});
	expect(bare, 'use stored.ts, or put the name through inPlace() from storage-slot.ts').toEqual([]);
});
