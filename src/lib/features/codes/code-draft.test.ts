import { describe, expect, it } from 'vitest';
import { promoSettings } from '#lib/core/promo/promo.test-support.ts';
import {
	blankSettings,
	dayOf,
	endOfDay,
	likeSettings,
	startOfDay,
	whatsWrong
} from './code-draft.ts';
import { codeList } from './code-list.ts';

const now = new Date(2026, 11, 27, 13).getTime();
const named = { ...blankSettings(now), name: 'Expo' };

describe('a new code', () => {
	it('needs only a name to be made', () => {
		expect(whatsWrong(blankSettings(now))?.tab).toBe('code');
		expect(whatsWrong(named)).toBeUndefined();
	});

	it('says which tab has something to put right', () => {
		expect(whatsWrong({ ...named, gives: [] })?.tab).toBe('gives');
		expect(whatsWrong({ ...named, make: { kind: 'separate', count: 0 } })?.tab).toBe('code');
		expect(whatsWrong({ ...named, until: named.from - 1 })?.tab).toBe('limits');
		expect(whatsWrong({ ...named, who: 'group' })?.tab).toBe('limits');
		const words = { ...named.words, link: 'Join us', path: 'https://elsewhere.example' };
		expect(whatsWrong({ ...named, words })?.tab).toBe('words');
	});

	it('works for the whole of its last day', () => {
		const until = endOfDay('2026-12-27');
		expect(dayOf(until)).toBe('2026-12-27');
		expect(until + 1).toBe(startOfDay('2026-12-28'));
		expect(whatsWrong({ ...named, until })).toBeUndefined();
	});

	it('starts from another code without its past days', () => {
		const old = promoSettings({ make: { kind: 'shared' }, from: 5, until: 10 });
		const like = likeSettings(old, now);
		expect(like.make).toEqual({ kind: 'shared' });
		expect(like.until).toBeNull();
		expect(dayOf(like.from)).toBe('2026-12-27');
		expect(like.gives).toEqual(old.gives);
	});
});

it('lists each code with its link', () => {
	const codes = [{ code: 'K7QM2XRD9FHT', used: 1 }];
	expect(codeList({ codes }, 'https://app.example', ['Code', 'Link', 'Used'])).toBe(
		'Code,Link,Used\r\nK7QM-2XRD-9FHT,https://app.example/use-a-code#K7QM2XRD9FHT,1\r\n'
	);
});
