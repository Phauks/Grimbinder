import { beforeEach, describe, expect, it } from 'vitest';
import { inPlaceOf } from '#lib/ui/storage-places.ts';
import { isPlaceOf } from '#lib/ui/storage-slot.ts';
import { signedOutOf, wantedByAnother } from './push-others.ts';
import { parsePushUses, USES_KEY } from './push-uses.ts';

describe('push uses on this device', () => {
	it('counts a subscription from before invites as Back to town', () => {
		expect(parsePushUses(undefined, true)).toEqual(['call-town']);
		expect(parsePushUses(undefined, false)).toEqual([]);
	});

	it('keeps the stored uses, and drops anything it does not know', () => {
		expect(parsePushUses(['invites'], true)).toEqual(['invites']);
		expect(parsePushUses(['call-town', 'invites', 'other', 3], true)).toEqual([
			'call-town',
			'invites'
		]);
		expect(parsePushUses([], true)).toEqual([]);
	});

	it('keeps groups as a use of its own (plan M119)', () => {
		expect(parsePushUses(['groups', 'invites'], true)).toEqual(['groups', 'invites']);
	});
});

describe('the subscription with several accounts on this device', () => {
	const store = new Map<string, string>();
	beforeEach(() => {
		store.clear();
		globalThis.localStorage = {
			get length() {
				return store.size;
			},
			key: (i: number) => [...store.keys()][i] ?? null,
			getItem: (key: string) => store.get(key) ?? null,
			setItem: (key: string, value: string) => void store.set(key, value)
		} as Storage;
	});

	it('is kept while another account wants it, until that one is signed out of', () => {
		isPlaceOf('ann');
		store.set(USES_KEY, '["invites"]');
		expect(wantedByAnother()).toBe(false);
		store.set(inPlaceOf('bob', USES_KEY), '["messages"]');
		expect(wantedByAnother()).toBe(true);
		signedOutOf('bob');
		expect(wantedByAnother()).toBe(false);
		expect(store.get(USES_KEY)).toBe('["invites"]');
	});

	it("leaves Back to town on, which is the room's and not the account's", () => {
		isPlaceOf('ann');
		store.set(USES_KEY, '["call-town","groups"]');
		signedOutOf('ann');
		expect(store.get(USES_KEY)).toBe('["call-town"]');
	});
});
