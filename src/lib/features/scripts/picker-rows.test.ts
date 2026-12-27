import { describe, expect, it } from 'vitest';
import { loadScript } from '#lib/core/data/index.ts';
import { classicScript, WEREWOLF_FILE } from '#lib/core/testing/games/index.ts';
import { testGameData, testGameScript } from '#lib/core/testing/game-data.ts';
import { filterRows, nextSort, pickerRow, sortRows, type PickerRow } from './picker-rows.ts';

const data = testGameData();

function custom(name: string, author: string | undefined, ids: string[]) {
	const script = loadScript(
		[{ id: '_meta', name, ...(author ? { author } : {}) }, ...ids],
		data
	).script!;
	return script;
}

const tb = pickerRow(testGameScript('first-round'), 'tb', 'official');
const small = pickerRow(
	custom('Tiny Town', 'Zed', ['cardcounter', 'pianoplayer', 'folkhero', 'apothecary', 'outlaw']),
	'tiny',
	'connector',
	'Teensyville'
);
const anon = pickerRow(
	custom('Anon', undefined, ['barkeep', 'railroadtycoon', 'outlaw']),
	'anon',
	'recent'
);
const rows: PickerRow[] = [tb, small, anon];
const ALL = ['official', 'connector', 'recent', 'profile', 'workshop'] as const;

describe('pickerRow', () => {
	it('counts Citizens, Outcasts, Henchmen and Beasts, and calls small scripts Teensyville', () => {
		expect(tb).toMatchObject({ characters: 22, kind: 'Full', author: '' });
		expect(small).toMatchObject({ characters: 5, kind: 'Teensyville', note: 'Teensyville' });
	});

	it("counts the characters a script's own game deals", () => {
		const classic = loadScript(classicScript(WEREWOLF_FILE), data).script!;
		expect(pickerRow(classic, 'classic', 'recent').characters).toBe(classic.characters.length);
	});

	it("carries the author's logo, or none", () => {
		const logo = 'https://example.com/logo.png';
		const own = loadScript(
			[{ id: '_meta', name: 'Own', logo }, 'cardcounter', 'outlaw'],
			data
		).script!;
		expect(pickerRow(own, 'own', 'recent').logo).toBe(logo);
		expect(anon.logo).toBeUndefined();
	});
});

describe('filterRows', () => {
	it('searches names, authors and character names, every word', () => {
		expect(filterRows(rows, { term: 'tiny', sources: ALL, kind: '' })).toEqual([small]);
		expect(filterRows(rows, { term: 'zed', sources: ALL, kind: '' })).toEqual([small]);
		expect(filterRows(rows, { term: 'Railroad Tycoon outlaw', sources: ALL, kind: '' })).toEqual([
			tb,
			anon
		]);
	});

	it('filters by author and characters, the way BotC Scripts does', () => {
		expect(filterRows(rows, { term: '', sources: ALL, kind: '', author: 'ze' })).toEqual([small]);
		expect(
			filterRows(rows, { term: '', sources: ALL, kind: '', include: ['railroad-tycoon'] })
		).toEqual([tb, anon]);
		expect(
			filterRows(rows, { term: '', sources: ALL, kind: '', exclude: ['railroadtycoon'] })
		).toEqual([small]);
		expect(
			filterRows(rows, { term: '', sources: ALL, kind: '', oneDemon: true }, data).map((r) => r.key)
		).toEqual(['tb', 'tiny', 'anon']);
	});

	it('filters by source and by kind', () => {
		expect(filterRows(rows, { term: '', sources: ['official'], kind: '' })).toEqual([tb]);
		expect(filterRows(rows, { term: '', sources: ALL, kind: 'Full' })).toEqual([tb]);
	});
});

describe('sortRows', () => {
	it('keeps source order without a sort', () => {
		expect(sortRows(rows, undefined)).toEqual(rows);
	});

	it('sorts by a column either way, ties by name', () => {
		expect(sortRows(rows, { column: 'name', descending: false }).map((r) => r.key)).toEqual([
			'anon',
			'tb',
			'tiny'
		]);
		expect(sortRows(rows, { column: 'characters', descending: true }).map((r) => r.key)).toEqual([
			'tb',
			'tiny',
			'anon'
		]);
	});

	it('puts scripts without an author last in both directions', () => {
		for (const descending of [false, true]) {
			expect(sortRows(rows, { column: 'author', descending })[0]).toBe(small);
		}
	});
});

describe('nextSort', () => {
	it('goes ascending, descending, then off', () => {
		const first = nextSort(undefined, 'name');
		expect(first).toEqual({ column: 'name', descending: false });
		const second = nextSort(first, 'name');
		expect(second).toEqual({ column: 'name', descending: true });
		expect(nextSort(second, 'name')).toBeUndefined();
		expect(nextSort(second, 'author')).toEqual({ column: 'author', descending: false });
	});
});
