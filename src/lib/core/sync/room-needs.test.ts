import { describe, expect, it } from 'vitest';
import { publicGame, type PublicListing } from './public-games.ts';
import { newRoom, playerView } from './room.ts';
import {
	asksFor,
	MAX_ROOM_NEEDS,
	readRoomNeeds,
	setRoomNeeds,
	type RoomNeed
} from './room-needs.ts';

// Trevor (2026-12-18): show "what dependencies and items are necessary to join a room", and
// let each player choose "Add to Library" or "Add for this Session".

const rule: RoomNeed = {
	id: 'lanternfes',
	kind: 'special-rule',
	name: 'Lantern Festival',
	author: 'ola2646',
	version: 2
};
const art: RoomNeed = {
	id: 'inkedpack1',
	kind: 'art-pack',
	name: 'Inked',
	author: 'mira',
	version: 1
};

describe('the Workshop items a room names', () => {
	it('are kept in the room, shown to phones and on the public game page, then cleared', () => {
		const named = setRoomNeeds(newRoom('host'), [rule, art]);
		expect(named.needs).toEqual([rule, art]);
		const withAlex = { ...named, members: [{ memberId: 'alex', name: 'Alex' }] };
		expect(playerView(withAlex, 'alex').needs).toEqual([rule, art]);
		const listing: PublicListing = {
			name: 'Thursdays',
			description: '',
			tags: [],
			players: 'everyone',
			language: 'en',
			talk: 'voice'
		};
		expect(publicGame('123456', named, undefined, listing, {}).needs).toEqual([rule, art]);
		const cleared = setRoomNeeds(withAlex, []);
		expect(cleared.needs).toBeUndefined();
		expect(playerView(cleared, 'alex').needs).toBeUndefined();
		expect(publicGame('123456', cleared, undefined, listing, {}).needs).toBeUndefined();
	});

	it('change nothing when the same, or when anything is malformed', () => {
		const named = setRoomNeeds(newRoom('host'), [rule]);
		expect(setRoomNeeds(named, [{ ...rule }])).toBe(named);
		expect(setRoomNeeds(named, 'nope')).toBe(named);
		expect(setRoomNeeds(named, [{ ...rule, id: 'not an id' }])).toBe(named);
		expect(setRoomNeeds(named, [{ ...rule, kind: 'sound' }])).toBe(named);
		expect(setRoomNeeds(named, [{ ...rule, version: 0 }])).toBe(named);
		expect(setRoomNeeds(named, [{ ...rule, name: ' ' }])).toBe(named);
		expect(setRoomNeeds(named, [rule, rule])).toBe(named);
	});

	it('are at most a fixed number', () => {
		const many = Array.from({ length: MAX_ROOM_NEEDS + 1 }, (_, i) => ({
			...rule,
			id: `item${String(i).padStart(6, '0')}`
		}));
		expect(readRoomNeeds(many)).toBeUndefined();
		expect(readRoomNeeds(many.slice(1))).toHaveLength(MAX_ROOM_NEEDS);
	});

	it('ask a player only for what they lack, never for an art pack', () => {
		expect(asksFor(rule, undefined)).toBe(true);
		expect(asksFor(rule, 1)).toBe(false);
		expect(asksFor(rule, 2)).toBe(false);
		// Only an older first number is too old to play with: 2.4 is, 3.0 isn't.
		const third = { ...rule, version: 3_001_000 };
		expect(asksFor(third, 2_004_000)).toBe(true);
		expect(asksFor(third, 3_000_000)).toBe(false);
		expect(asksFor(art, undefined)).toBe(false);
	});
});
