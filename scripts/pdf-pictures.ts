/**
 * `npm run pdf:pictures`: builds the PDF reader's picture readers (programs/pdf-pictures) from
 * their Rust and puts them in the app. pdf.js calls its own by letters that change from release
 * to release, so each name of ours becomes the letter this release has for it.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lettersOf, renamed } from './lib/pdf-letters.ts';

const root = join(import.meta.dirname, '..');
const program = join(root, 'programs/pdf-pictures');
const pdfjs = readFileSync(
	join(root, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'),
	'utf8'
);
const target = 'wasm32-unknown-unknown';

for (const [feature, theirs] of [
	['jpeg2000', 'openjpeg'],
	['fax', 'jbig2']
] as const) {
	const to = join(program, 'target', feature);
	execFileSync(
		'cargo',
		[
			'build',
			'--release',
			'--locked',
			'--target',
			target,
			'--features',
			feature,
			'--target-dir',
			to
		],
		{ cwd: program, stdio: 'inherit' }
	);
	const built = readFileSync(join(to, target, 'release/pdf_pictures.wasm'));
	const file = join(root, 'src/lib/ui/pdf', `${feature}.wasm`);
	writeFileSync(file, renamed(built, lettersOf(pdfjs, theirs)));
}
