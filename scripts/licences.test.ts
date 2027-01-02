import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import list from '../src/lib/features/about/libraries/list.json' with { type: 'json' };
import texts from '../src/lib/features/about/libraries/texts.json' with { type: 'json' };
import leftOut from './lib/libraries-left-out.json' with { type: 'json' };
import { crateNames, goNames, npmNames, theLicence } from './lib/libraries.ts';

const root = fileURLToPath(new URL('../', import.meta.url));

describe('the code libraries on Credits', () => {
	it.each([
		['npm', npmNames(root), list.website, leftOut.website],
		['Cargo', crateNames(root), list.apps, leftOut.crates],
		[
			'Cargo, for pictures in PDFs,',
			crateNames(root, 'programs/pdf-pictures').filter((name) => name !== 'pdf-pictures'),
			list.website,
			leftOut.pictures
		],
		['Go', goNames(root), list.apps, leftOut.go]
	])(
		'have every library %s installs, or say it is left out (npm run licences)',
		(_, installed, listed, out) => {
			const known = new Set([...listed.map((library) => library.name), ...out]);
			expect(installed.length).toBeGreaterThan(3);
			expect(installed.filter((name) => !known.has(name))).toEqual([]);
		}
	);

	it('each open their licence', () => {
		for (const { name, licence, page, text } of [...list.website, ...list.apps]) {
			expect(licence, name).not.toBe('');
			expect(page, name).toMatch(/^https:\/\//);
			expect(texts[text]?.length, name).toBeGreaterThan(200);
		}
	});

	it('take the first licence we prefer where there is a choice, and all of them where not', () => {
		expect(theLicence('Apache-2.0 OR MIT')).toBe('MIT');
		expect(theLicence('Unlicense/MIT')).toBe('MIT');
		expect(theLicence('(MIT OR Apache-2.0) AND Unicode-3.0')).toBe('MIT and Unicode-3.0');
		expect(theLicence('MPL-2.0')).toBe('MPL-2.0');
	});
});
