import { beforeEach, describe, expect, it } from 'vitest';
import { draftListing, emptyDraft, readListingDraft, writeListingDraft } from './listing-draft.ts';

const NOW = 1_800_000_000_000;
const store = new Map<string, string>();

beforeEach(() => {
	store.clear();
	globalThis.localStorage = {
		getItem: (k: string) => store.get(k) ?? null,
		setItem: (k: string, v: string) => void store.set(k, v),
		removeItem: (k: string) => void store.delete(k)
	} as Storage;
});

describe('the listing draft', () => {
	it('reads as empty until one is written, then as written', () => {
		expect(readListingDraft().listing.name).toBe('');
		const draft = emptyDraft();
		draft.listing = { ...draft.listing, name: 'Friday night town', tags: ['casual'] };
		draft.startsIn = 30;
		writeListingDraft(draft);
		expect(readListingDraft()).toEqual(draft);
	});

	it('reads a draft in another format as empty', () => {
		store.set('grimbinder-public-listing', JSON.stringify({ v: 0, name: 'Old' }));
		expect(readListingDraft()).toEqual(emptyDraft());
	});

	it('starts the listing from now, with the planned seats', () => {
		const draft = { ...emptyDraft(), startsIn: 15 as const };
		draft.listing.name = 'Town';
		expect(draftListing(draft, NOW, 12)).toMatchObject({
			name: 'Town',
			startsAt: NOW + 15 * 60_000,
			seats: 12
		});
		expect(draftListing({ ...draft, startsIn: 'now' }, NOW)).not.toHaveProperty('startsAt');
	});
});
