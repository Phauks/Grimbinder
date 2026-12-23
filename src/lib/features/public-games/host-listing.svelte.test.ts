import { describe, expect, it } from 'vitest';
import type { PublicListing } from '#lib/core/sync/public-games.ts';
import type { ClientMessage } from '#lib/core/sync/room-protocol.ts';
import { HostListing } from './host-listing.svelte.ts';

const listing: PublicListing = {
	name: 'Town',
	description: '',
	tags: [],
	players: 'everyone',
	language: 'en',
	talk: 'voice'
};

function host(online: boolean) {
	const sent: ClientMessage[] = [];
	const state = { online };
	const store = new HostListing((m) => {
		if (state.online) sent.push(m);
		return state.online;
	});
	return { sent, state, store };
}

describe('HostListing', () => {
	it('sends a listing set while offline once the room is back, until the room has it', () => {
		const { sent, state, store } = host(false);
		expect(store.set(listing)).toBe(false);
		state.online = true;
		store.resend();
		expect(sent).toEqual([{ type: 'listing', listing }]);
		store.receive({ type: 'listing', listing });
		store.resend();
		expect(sent).toHaveLength(1);
		expect(store.current).toEqual(listing);
	});

	it('keeps why the room turned it down, and stops sending it', () => {
		const { sent, store } = host(true);
		store.set(listing);
		store.receive({ type: 'listing', listing: null, refused: 'sign-in' });
		expect(store.refused).toBe('sign-in');
		expect(store.current).toBeNull();
		store.resend();
		expect(sent).toHaveLength(1);
	});
});
