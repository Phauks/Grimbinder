import { afterEach, describe, expect, it } from 'vitest';
import { readPhrases } from './read-phrases.ts';

describe('readPhrases', () => {
	afterEach(() => document.body.replaceChildren());

	function shown(html: string) {
		const root = document.createElement('div');
		root.innerHTML = html;
		document.body.append(root);
		return readPhrases(root);
	}

	it('ends a phrase at a block and at a sentence, not inside a word or a number', () => {
		const phrases = shown(
			'<h3>Deputy</h3><p>Each night*, choose a <b>player</b>. They are safe! Version 1.5</p>'
		);
		expect(phrases.map((p) => p.text)).toEqual([
			'Deputy',
			'Each night*, choose a player.',
			'They are safe!',
			'Version 1.5'
		]);
	});

	it('leaves out what a screen reader would', () => {
		const phrases = shown(
			'<p>Read</p><p hidden>Hidden</p><p aria-hidden="true">Drawn</p><p style="visibility:hidden">Kept room</p>'
		);
		expect(phrases.map((p) => p.text)).toEqual(['Read']);
	});

	it('knows where a phrase and each of its words are, across elements', () => {
		const [first, second] = shown('<p>  Choose a <b>player</b>. Then sleep.</p>');
		expect(first!.range().toString()).toBe('Choose a player.');
		expect(first!.range(9, 15).toString()).toBe('player');
		expect(second!.range().toString()).toBe('Then sleep.');
	});
});
