import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PublicGameState } from './public-projection.ts';
import {
	hostView,
	join,
	newRoom,
	playerView,
	publish,
	publishTable,
	removeMember,
	seat,
	setLook,
	setName,
	townView,
	type RoomState
} from './room.ts';

// Who in a room is sent anyone's flags: the people playing, never a spectator or the town screen.

const ALEX = { ids: ['trans', 'bi'], place: 'name' } as const;
const HOST = { ids: ['pride'], place: 'ring' as const };

const state: PublicGameState = {
	seats: ['a', 'b'].map((id, i) => ({ seatId: id as SeatId, seatNumber: i + 1, dead: false })),
	today: { nominations: [], executions: [] }
};

/** Alex, who shows flags, in seat a; Sam in seat b; Jo watching, who shows one too. */
function room(): RoomState {
	let r = publish(newRoom('hash'), 'g1', state);
	for (const m of ['alex', 'sam', 'jo']) r = setName(join(r, m)!, m, { name: m });
	r = seat(seat(r, 'alex', 'a'), 'sam', 'b');
	r = setLook(r, 'jo', { flags: { ids: ['ace'], place: 'name' } });
	return setLook(r, 'alex', { avatar: 'initials', flags: ALEX });
}

const withHost = (flags?: unknown) =>
	publishTable(
		room(),
		{ type: 'publish', gameId: 'g1', state, flags: flags as typeof HOST & { ids: ['pride'] } },
		new Set()
	);

describe('flags in a room', () => {
	it("reach seated players and the Storyteller's device", () => {
		expect(playerView(room(), 'sam').flags).toEqual({ seats: { a: ALEX } });
		expect(hostView(room()).members[0].flags).toEqual(ALEX);
		expect(playerView(withHost(HOST), 'sam').flags).toEqual({
			seats: { a: ALEX },
			storyteller: HOST
		});
	});

	it('never reach a spectator, the town screen or the public table', () => {
		const r = withHost(HOST);
		// Jo still knows their own.
		const { me, ...jo } = playerView(r, 'jo');
		expect(me.flags).toEqual({ ids: ['ace'], place: 'name' });
		for (const seen of [jo, townView(r), r.public])
			expect(JSON.stringify(seen)).not.toMatch(/trans|pride|"flags"/);
	});

	it('go once they are cleared, and with a phone that is removed', () => {
		expect(
			playerView(setLook(room(), 'alex', { avatar: 'initials' }), 'sam').flags
		).toBeUndefined();
		expect(
			playerView(
				publishTable(withHost(HOST), { type: 'publish', gameId: 'g1', state }, new Set()),
				'sam'
			).flags
		).toEqual({ seats: { a: ALEX } });
		expect(JSON.stringify(removeMember(room(), 'alex'))).not.toContain('trans');
	});

	it('stay with a player who changes seat, and an unchanged look changes nothing', () => {
		const moved = seat(room(), 'alex', 'b');
		expect(playerView(moved, 'alex').flags).toEqual({ seats: { b: ALEX } });
		const r = room();
		expect(setLook(r, 'alex', { avatar: 'initials', flags: ALEX })).toBe(r);
	});

	it("drop what isn't one of our flags", () => {
		const r = setLook(room(), 'alex', { flags: { ids: ['<svg>'], place: 'name' } });
		expect(r.members[0].flags).toBeUndefined();
		expect(withHost({ ids: ['<svg>'], place: 'name' }).storytellerFlags).toBeUndefined();
	});
});
