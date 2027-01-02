import { readFileSync, existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { lettersOf } from './lib/pdf-letters.ts';
import { PDF_FILES_AT } from '../src/lib/ui/pdf/pdf-files.ts';
import { PDF_FILES } from './lib/pdf-files.ts';

const WORKER = 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs';

it("keeps the reader's files at an address of pdf.js's own version", () => {
	const { version } = JSON.parse(readFileSync('node_modules/pdfjs-dist/package.json', 'utf8'));
	expect(PDF_FILES_AT).toMatch(new RegExp(`^/pdf/${version}-\\d+/$`));
	expect(Object.values(PDF_FILES).filter((file) => !existsSync(file))).toEqual([]);
});

// pdf.js calls its picture readers by letters that change from release to release: run
// `npm run pdf:pictures` when this fails after an update (programs/pdf-pictures/README.md).
it.each(['openjpeg', 'jbig2'] as const)(
	'calls our %s by the letters this pdf.js does',
	async (theirs) => {
		const { imports, exports } = lettersOf(readFileSync(WORKER, 'utf8'), theirs);
		const ours = await WebAssembly.compile(readFileSync(PDF_FILES[`${theirs}.wasm`]));
		const ends = WebAssembly.Module.exports(ours).map(({ name }) => name);
		const needs = WebAssembly.Module.imports(ours).map(({ name }) => name);
		const wanted = Object.entries(exports).filter(([name]) => name !== '__emscripten_timeout');
		expect(ends.toSorted()).toEqual(wanted.map(([, letter]) => letter).toSorted());
		expect(Object.values(imports)).toEqual(expect.arrayContaining(needs));
	}
);
