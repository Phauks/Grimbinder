/**
 * Copies the brand (`src/lib/core/brand.ts`) into the files that can't import it, listed in
 * `scripts/lib/brand-files.ts`. Usage: `npm run brand:sync` after changing the brand; see
 * `docs/RENAME.md` for the rest of a rename.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { BRAND_COPIES, withBrand } from './lib/brand-files.ts';

const root = new URL('../', import.meta.url);
for (const path of Object.keys(BRAND_COPIES)) {
	const file = new URL(path, root);
	const text = readFileSync(file, 'utf8');
	const next = withBrand(path, text);
	if (next !== text) {
		writeFileSync(file, next);
		console.log(`Updated ${path}`);
	}
}
