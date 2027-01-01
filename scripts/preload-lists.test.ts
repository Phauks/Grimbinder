import { describe, expect, it } from 'vitest';
import { arrivedBefore, type FileImports } from '../preload-lists.ts';

/** `app` opens the pages; each page and part is `[imports, dynamicImports]`. */
const files = (from: Record<string, [string[], string[]]>) =>
	new Map<string, FileImports>(
		Object.entries(from).map(([file, [imports, dynamicImports]]) => [
			file,
			{ imports, dynamicImports }
		])
	);
const arrived = (from: Record<string, [string[], string[]]>, file: string) =>
	[...arrivedBefore(files(from), ['app']).get(file)!].sort();

describe('preload-lists', () => {
	const pages: Record<string, [string[], string[]]> = {
		app: [['svelte'], ['home', 'game']],
		svelte: [[], []],
		home: [['button'], ['dialog', 'share']],
		game: [
			['button', 'board'],
			['dialog', 'share']
		],
		button: [['svelte'], []],
		board: [[], ['log']],
		dialog: [['button', 'field'], []],
		share: [[], ['code']],
		field: [[], []],
		code: [[], []],
		log: [[], []]
	};

	it('counts what every screen loads and what the file imports', () => {
		expect(arrived(pages, 'app')).toEqual(['app', 'svelte']);
		expect(arrived(pages, 'home')).toEqual(['app', 'button', 'home', 'svelte']);
	});

	it('counts what only some of the files that open it had loaded as missing', () => {
		expect(arrived(pages, 'share')).toEqual(['app', 'button', 'share', 'svelte']);
	});

	it('counts what a shared file’s one user had loaded', () => {
		expect(arrived(pages, 'log')).toEqual(['app', 'board', 'button', 'game', 'log', 'svelte']);
	});

	it('settles on files that open each other', () => {
		const loop: Record<string, [string[], string[]]> = {
			app: [[], ['one', 'other']],
			one: [['shared'], ['two']],
			two: [[], ['one']],
			other: [[], ['two']],
			shared: [[], []]
		};
		expect(arrived(loop, 'one')).toEqual(['app', 'one', 'shared']);
		expect(arrived(loop, 'two')).toEqual(['app', 'two']);
	});
});
