/**
 * The lists of shared pieces (`docs/shared-components.md` and the areas in `docs/shared`): short
 * enough at the top to be read before every build, and each piece there once, as it is now.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const INDEX = 'docs/shared-components.md';
const areas = readdirSync('docs/shared').map((file) => `docs/shared/${file}`);

/** A file's entries: its list lines, without the dash. */
const entriesOf = (file: string): string[] =>
	readFileSync(file, 'utf8')
		.split('\n')
		.filter((line) => line.startsWith('- '))
		.map((line) => line.slice(2));

/** What an entry is for and the piece it names: two that agree on both are one entry twice. */
const pieceOf = (entry: string): string => entry.split('`').slice(0, 2).join('`');

describe('the lists of shared pieces', () => {
	it('start with an index that links every area and lists no piece itself', () => {
		const index = readFileSync(INDEX, 'utf8');
		for (const file of areas) expect(index).toContain(`(shared/${path.basename(file)})`);
		// This one is read before every build. The whole list came back when a branch from before
		// the split merged `main`: take `main`'s index, then move the branch's own lines.
		expect(
			entriesOf(INDEX).filter((entry) => entry.includes('.svelte`')),
			`Pieces go in their area's file in docs/shared. After merging main, run \`git checkout origin/main -- ${INDEX}\`, then add your branch's own lines there.`
		).toEqual([]);
		expect(index.length).toBeLessThan(6000);
	});

	it('list each piece once', () => {
		// Rules parts are listed by part, and one part can take two lines.
		const pieces = areas
			.filter((file) => !file.endsWith('rules.md'))
			.flatMap(entriesOf)
			.map(pieceOf);
		expect(pieces.filter((piece, i) => pieces.indexOf(piece) !== i)).toEqual([]);
	});

	it('name components that are there', () => {
		const components = new Set(
			readdirSync('src', { recursive: true, encoding: 'utf8' }).map((file) => path.basename(file))
		);
		const gone = areas.flatMap((file) =>
			entriesOf(file).flatMap((entry) =>
				(entry.match(/[\w-]+\.svelte\b(?!\.)/g) ?? [])
					.filter((name) => !components.has(name))
					.map((name) => `${file}: ${name}`)
			)
		);
		expect(gone).toEqual([]);
	});
});
