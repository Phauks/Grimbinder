import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { wordingNamed } from '../wording-by-module.ts';

const all = {
	'common.cancel': 'Cancel',
	'day.vote': 'Vote',
	'day.kind.exile': 'Exile',
	'day.kind.execution': 'Execution',
	'night.wake': 'Wake'
};
const named = (code: string) => Object.keys(wordingNamed(code, all));

describe('the wording a module brings', () => {
	it('is each message it names in full', () => {
		expect(named('t(\'day.vote\'); say({ key: "night.wake" })')).toEqual([
			'day.vote',
			'night.wake'
		]);
		expect(named('t(`day.vote`)')).toEqual(['day.vote']);
		expect(named("t('day.votes'); t('day.kind')")).toEqual([]);
	});

	it("is every message with a template's fixed start", () => {
		expect(named('t(`day.kind.${kind}`)')).toEqual(['day.kind.execution', 'day.kind.exile']);
	});

	it('leaves out the shared words, and paths that only look like an area', () => {
		expect(named("t('common.cancel'); at(`day.${part}`)")).toEqual([]);
	});
});

describe('the source', () => {
	/** `` t(`${row.label}Help`) `` or `` t(`day.${kind}`) ``: too little written out to find its words. */
	const HIDDEN = /(?<![\w.#])(?:t|say)\(\s*`(?:[a-z][\w-]*\.)?\$\{[^`]*`/g;
	const root = fileURLToPath(new URL('../src/', import.meta.url));

	it('writes out the start of every key it builds, so the build can find the words', () => {
		const hidden = readdirSync(root, { recursive: true, encoding: 'utf8' })
			.filter((file) => /\.(svelte|ts)$/.test(file) && !file.includes('.test.'))
			.flatMap((file) =>
				[...readFileSync(join(root, file), 'utf8').matchAll(HIDDEN)].map((m) => `${file}: ${m[0]}`)
			);
		expect(hidden, 'write the key out from its area and group: t(`day.kind.${kind}`)').toEqual([]);
	});
});
