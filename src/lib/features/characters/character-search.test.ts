import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import {
	foldForSearch,
	matchesReminderSearch,
	matchesSearch,
	searchGroups
} from './character-search.ts';

const data = testGameData();
const get = (id: string) => data.byId.get(id)!;

describe('character search', () => {
	it('ignores case and accents', () => {
		expect(foldForSearch('Fée ÉLAN')).toBe('fee elan');
		expect(matchesSearch(get('outlaw'), 'OUT')).toBe(true);
	});

	it('matches the name or the ability text, every word', () => {
		expect(matchesSearch(get('cardcounter'), 'pairs evil')).toBe(true);
		expect(matchesSearch(get('cardcounter'), 'pairs demon')).toBe(false);
		expect(matchesSearch(get('cardcounter'), '')).toBe(true);
	});

	it('groups matches by type in game order and applies the filter', () => {
		const chars = ['outlaw', 'cardcounter', 'apothecary', 'folkhero', 'pianoplayer'].map(get);
		expect(searchGroups(chars, '').map((g) => g.type)).toEqual([
			'townsfolk',
			'outsider',
			'minion',
			'demon'
		]);
		const groups = searchGroups(chars, '', (c) => c.type !== 'demon');
		expect(groups.flatMap((g) => g.characters.map((c) => c.id))).toEqual([
			'cardcounter',
			'pianoplayer',
			'folkhero',
			'apothecary'
		]);
	});

	it('lists name matches before ability-text matches', () => {
		const chars = ['cardcounter', 'pianoplayer', 'barkeep'].map(get);
		// "play" is in the Piano Player's name and in other abilities ("players").
		const ids = searchGroups(chars, 'play')[0].characters.map((c) => c.id);
		expect(ids[0]).toBe('pianoplayer');
	});
});

describe('reminder search', () => {
	const riverboatcaptain = { character: get('riverboatcaptain'), labels: ['Drunk'] };
	it("matches a character's name or its tokens' words, whatever the case", () => {
		expect(matchesReminderSearch(riverboatcaptain, 'BOAT')).toBe(true);
		expect(matchesReminderSearch(riverboatcaptain, 'dr')).toBe(true);
		expect(matchesReminderSearch(riverboatcaptain, 'poisoned')).toBe(false);
		expect(matchesReminderSearch(riverboatcaptain, '')).toBe(true);
	});
});
