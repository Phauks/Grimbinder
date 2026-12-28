import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { END, START, textOf } from '#lib/core/transcribe/model-text.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { MODEL, MODEL_FILES, PIECES, RUNTIME_BYTES } from './model-files.ts';

// A device knows a whole download by its size, so a file replaced here changes the list too.
describe("the captions' files", () => {
	it.each(Object.entries(MODEL_FILES))('%s is the size the app expects', (path, bytes) => {
		expect(statSync(`static${path}`).size).toBe(bytes);
	});

	it('are the model that the app names, in its licence and the credits too', () => {
		expect(readFileSync('static/licences/captions.txt', 'utf8')).toContain(MODEL.name);
		expect(t('shell.captionsCredit.by')).toContain(MODEL.name);
	});

	it('run on the installed runtime', () => {
		const wasm = 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm';
		expect(statSync(wasm).size).toBe(RUNTIME_BYTES);
	});

	it("hold the model's word pieces, each at its number", () => {
		const pieces = JSON.parse(
			gunzipSync(readFileSync(`static${PIECES}`)).toString('utf8')
		) as string[];
		expect([pieces[START], pieces[END]]).toEqual(['<s>', '</s>']);
		const hello = pieces.indexOf('▁Hello');
		expect(textOf([START, hello, END], pieces)).toBe('Hello');
	});
});
