import { describe, expect, it } from 'vitest';
import {
	promoLink,
	promoState,
	readAppPath,
	readCode,
	readPromoSettings,
	shownCode,
	usesInAll
} from './promo.ts';
import { promoSettings } from './promo.test-support.ts';
import { lengthEnds, readRewards, shownReward } from './rewards.ts';

const DAY = 24 * 60 * 60 * 1000;

describe('a code as people type it', () => {
	it('reads in any case, with spaces or dashes, and never as something else', () => {
		expect(readCode(' k7qm-2xrd 9fht ')).toBe('K7QM2XRD9FHT');
		for (const raw of ['', 'abcd', 'expo/k7qm', '<b>hello</b>', 'x'.repeat(40), 5, null])
			expect(readCode(raw)).toBeUndefined();
	});

	it('shows in fours', () => {
		expect(shownCode('K7QM2XRD9FHT')).toBe('K7QM-2XRD-9FHT');
	});

	it('goes in a link after the #, which no server is sent', () => {
		const link = new URL(promoLink('https://example.com', 'K7QM2XRD9FHT'));
		expect([link.pathname, link.search, link.hash]).toEqual(['/use-a-code', '', '#K7QM2XRD9FHT']);
	});
});

describe('an admin’s settings', () => {
	it('read as sent when every one is sound', () => {
		const settings = promoSettings();
		expect(readPromoSettings(JSON.parse(JSON.stringify(settings)))).toEqual(settings);
	});

	it.each([
		['no name', { name: ' ' }],
		['nothing to give', { gives: [] }],
		['an end before its start', { from: 5, until: 5 }],
		['no codes', { make: { kind: 'separate', count: 0 } as const }],
		['nobody', { people: 0 }],
		['a group’s members, with no group', { who: 'group' as const }]
	])('are refused with %s', (_, change) => {
		expect(readPromoSettings(promoSettings(change))).toBeUndefined();
	});

	it('refuse a button that would leave the app', () => {
		for (const path of ['//evil.example', '/\\evil.example', 'https://evil.example', 'groups'])
			expect(readAppPath(path)).toBeUndefined();
		expect(readAppPath('/groups#group=ABC')).toBe('/groups#group=ABC');
	});

	it('let a code give one of several rewards only when there are several', () => {
		expect(readPromoSettings(promoSettings({ choose: true }))?.choose).toBe(false);
	});
});

describe('rewards', () => {
	const pro = promoSettings().gives[0];
	const other = { kind: 'other', text: 'A pin', how: 'At the booth' } as const;

	it('are refused as a whole when one isn’t sound, or a kind comes twice that can’t', () => {
		expect(readRewards([pro, other, other])).toEqual([pro, other, other]);
		expect(readRewards([pro, pro])).toBeUndefined();
		expect(readRewards([pro, { kind: 'gold' }])).toBeUndefined();
		expect(readRewards([{ ...pro, length: { n: 0, unit: 'month' } }])).toBeUndefined();
	});

	it('never show a group’s own code, which would let anyone ask to join', () => {
		expect(shownReward({ kind: 'group', code: 'ABCDEF', name: 'Town' })).toEqual({
			kind: 'group',
			name: 'Town'
		});
	});

	it('last to the end of a day', () => {
		const now = Date.UTC(2026, 11, 27, 15);
		expect(lengthEnds({ n: 1, unit: 'month' }, now)).toBe(Date.UTC(2027, 0, 28));
		expect(lengthEnds({ n: 2, unit: 'week' }, now)).toBe(Date.UTC(2027, 0, 11));
		expect(lengthEnds({ until: 5 }, now)).toBe(5);
		expect(lengthEnds(null, now)).toBeNull();
	});
});

describe('how long a code works', () => {
	it('has as many uses as its codes or its people allow, whichever is fewer', () => {
		expect(usesInAll(promoSettings())).toBe(3);
		expect(usesInAll(promoSettings({ people: 2 }))).toBe(2);
		expect(usesInAll(promoSettings({ uses: null }))).toBeNull();
		const make = { kind: 'shared' } as const;
		expect(usesInAll(promoSettings({ make, uses: null, people: 50, perPerson: 2 }))).toBe(100);
	});

	it('follows its dates, its switch and its uses', () => {
		const settings = promoSettings({ from: DAY, until: 3 * DAY });
		const state = (now: number, on = true, used = 0) =>
			promoState(settings, on, { used, people: used }, now);
		expect(state(0)).toBe('not-yet');
		expect(state(DAY)).toBe('on');
		expect(state(DAY, false)).toBe('off');
		expect(state(DAY, true, 3)).toBe('used-up');
		expect(state(3 * DAY)).toBe('ended');
	});
});
