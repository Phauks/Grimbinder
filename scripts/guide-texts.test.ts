import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { guideTextsIn, readGuideTexts } from '../guide-texts.ts';

describe('guide-texts', () => {
	it('gives `about` a key for its text, and keeps the rest of the code', () => {
		const { code, texts } = guideTextsIn("a: about(\n\t'The role’s \\'name\\'.', STR), b: opt(T)");
		const [[key, text]] = [...texts];
		expect(code).toBe(`a: about(\n\t'${key}', STR), b: opt(T)`);
		expect(text).toBe("'The role’s \\'name\\'.'");
	});

	it('leaves a text built from a value, and other uses of the word', () => {
		const code = "about(`Up to ${MOST}.`, COUNT); { about: 'Its goal', x: 1 }";
		expect(guideTextsIn(code)).toEqual({ code, texts: new Map() });
	});

	it('gives the same text the same key wherever it is', () => {
		const [first] = guideTextsIn("about('Its name.', STR)").texts.keys();
		const [again] = guideTextsIn("x(about('Its name.', T))").texts.keys();
		expect(first).toBe(again);
	});

	it('finds the texts core writes, each with a key of its own', () => {
		const root = fileURLToPath(new URL('..', import.meta.url));
		expect(readGuideTexts(root).size).toBeGreaterThan(200);
	});
});
