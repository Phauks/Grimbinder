import { describe, expect, it } from 'vitest';
import { FLAG_ART } from './flag-art.ts';
import {
	FLAG_IDS,
	nameFlags,
	parseFlagChoice,
	parseShownFlags,
	ringFlag,
	sameFlags,
	shownFlags
} from './flags.ts';
import { readSharedLook } from './look.ts';

// Trevor, 2026-12-23: "enable flag usage, next to name or with images"; each person picks which.

const agreed = '2026-12-23T06:00:00.000Z';

describe('flags as sent', () => {
	it('keeps two beside a name and one as a ring, each once and only ours', () => {
		const ids = ['bi', 'bi', 'made-up', 'trans', 'pan'];
		expect(parseShownFlags({ ids, place: 'name' })).toEqual({
			ids: ['bi', 'trans'],
			place: 'name'
		});
		expect(parseShownFlags({ ids, place: 'ring' })).toEqual({ ids: ['bi'], place: 'ring' });
	});

	it('is none without a flag we have or a place', () => {
		for (const raw of [
			undefined,
			null,
			'bi',
			{ ids: ['bi'] },
			{ ids: ['bi'], place: 'hat' },
			{ ids: 'bi', place: 'name' },
			{ ids: ['toString'], place: 'name' }
		])
			expect(parseShownFlags(raw)).toBeUndefined();
	});

	it('draws each in its own place only', () => {
		const name = { ids: ['bi', 'trans'], place: 'name' } as const;
		expect(nameFlags({ ...name, ids: [...name.ids] })).toEqual(['bi', 'trans']);
		expect(ringFlag({ ...name, ids: [...name.ids] })).toBeUndefined();
		expect(nameFlags({ ids: ['bi'], place: 'ring' })).toEqual([]);
		expect(ringFlag({ ids: ['bi'], place: 'ring' })).toBe('bi');
		expect(nameFlags(undefined)).toEqual([]);
	});

	it('tells a changed place or order from the same flags', () => {
		expect(sameFlags({ ids: ['bi'], place: 'name' }, { ids: ['bi'], place: 'name' })).toBe(true);
		expect(sameFlags({ ids: ['bi'], place: 'name' }, { ids: ['bi'], place: 'ring' })).toBe(false);
		expect(sameFlags({ ids: ['bi'], place: 'name' }, undefined)).toBe(false);
		expect(sameFlags(undefined, undefined)).toBe(true);
	});
});

describe('a kept choice', () => {
	it('needs the day the person agreed to it', () => {
		expect(parseFlagChoice({ ids: ['bi'], place: 'name' })).toBeUndefined();
		expect(parseFlagChoice({ ids: ['bi'], place: 'name', agreed: 'soon' })).toBeUndefined();
		expect(parseFlagChoice({ ids: ['bi'], place: 'name', agreed })).toEqual({
			ids: ['bi'],
			place: 'name',
			agreed,
			friends: false,
			everyone: false
		});
	});

	it('is shown without who sees it or when it was made', () => {
		const choice = parseFlagChoice({ ids: ['bi'], place: 'name', agreed, everyone: true });
		// Everyone includes friends.
		expect(choice).toMatchObject({ friends: true, everyone: true });
		expect(shownFlags(choice)).toEqual({ ids: ['bi'], place: 'name' });
	});

	it('is apart from the look a profile shows, which has its own switch', () => {
		const flags = { ids: ['bi'], place: 'name', agreed };
		const shared = readSharedLook({ flags, flavour: 'Hello', publicProfile: true });
		expect(shared.look).toEqual({ tagline: 'Hello' });
		expect(shared.flags).toEqual({
			shown: { ids: ['bi'], place: 'name' },
			friends: false,
			everyone: false
		});
	});
});

it('has a drawing for every flag', () => {
	for (const id of FLAG_IDS) expect(FLAG_ART[id].shapes.length).toBeGreaterThan(0);
});
