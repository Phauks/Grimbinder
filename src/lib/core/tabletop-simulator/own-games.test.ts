import { expect, it } from 'vitest';
import { byNewest, gameNumber, nameInFile, readGameNames } from './own-games.ts';

it('names games from the list, whichever system wrote it', () => {
	const names = readGameNames([
		{ Directory: 'C:\\Users\\Ann\\Mods\\Workshop\\123.json', Name: '[b]The Frozen Inn[/b]' },
		{ Directory: '/home/ann/Mods/Workshop/456.json', Name: 'Lantern Street' },
		{ Directory: '/home/ann/Mods/Workshop/789.json', Name: '' },
		{ Directory: '/home/ann/Mods/Workshop/notes.txt', Name: 'Notes' },
		{ Name: 'No file' }
	]);
	expect([...names]).toEqual([
		['123', 'The Frozen Inn'],
		['456', 'Lantern Street']
	]);
	expect(readGameNames({ not: 'a list' }).size).toBe(0);
});

it('tells a game’s file from the others beside it', () => {
	expect(gameNumber('123.json')).toBe('123');
	expect(gameNumber('123.png')).toBeUndefined();
	expect(gameNumber('WorkshopFileInfos.json')).toBeUndefined();
});

it('finds the name in the start of a file, cut off anywhere', () => {
	expect(nameInFile('{\n  "SaveName": "Ann\\u2019s \\"Inn\\"",\n  "Ga')).toBe('Ann’s "Inn"');
	expect(nameInFile('{\n  "SaveName": "Ann')).toBeUndefined();
	expect(nameInFile('{"SaveName": ""}')).toBeUndefined();
});

it('puts the newest first', () => {
	const games = [
		{ name: 'B', updated: 1 },
		{ name: 'C', updated: 2 },
		{ name: 'A', updated: 1 }
	];
	expect(byNewest(games).map((game) => game.name)).toEqual(['C', 'A', 'B']);
});
