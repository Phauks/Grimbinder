import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PublicGameState } from './public-projection.ts';
import {
	hostView,
	join,
	newRoom,
	playerView,
	publishTable,
	seat,
	setName,
	townView
} from './room.ts';

// Who is sent the stats only their own player may see: that player's device, and no other.

const state: PublicGameState = {
	seats: ['a', 'b'].map((id, i) => ({
		seatId: id as SeatId,
		seatNumber: i + 1,
		dead: false,
		stats: { lives: 3 }
	}))
};

function room(stats: unknown) {
	const r = publishTable(
		newRoom('hash'),
		{ type: 'publish', gameId: 'g1', state, stats: stats as Record<SeatId, never> },
		new Set()
	);
	const joined = ['alex', 'sam', 'jo'].reduce(
		(all, m) => setName(join(all, m)!, m, { name: m }),
		r
	);
	return seat(seat(joined, 'alex', 'a'), 'sam', 'b');
}

describe('a player’s own stats in a room', () => {
	it('reach that player’s device alone', () => {
		const r = room({ a: { money: 71 }, b: { money: 82 } });
		expect(playerView(r, 'alex').stats).toEqual({ money: 71 });
		expect(playerView(r, 'sam').stats).toEqual({ money: 82 });
		expect(JSON.stringify(playerView(r, 'alex'))).not.toMatch('82');
		for (const view of [playerView(r, 'jo'), townView(r), hostView(r), r.public])
			expect(JSON.stringify(view)).not.toMatch(/money|71|82/);
	});

	it('go when the table is sent without them', () => {
		const r = room({ a: { money: 71 } });
		const next = publishTable(r, { type: 'publish', gameId: 'g1', state }, new Set());
		expect(playerView(next, 'alex').stats).toBeUndefined();
	});

	it('drop what isn’t a stat of a seat at the table', () => {
		expect(room({ z: { money: 1 }, a: { money: 'lots', luck: -1, mana: 4.5 } }).seatStats).toBe(
			undefined
		);
		expect(room('all of them').seatStats).toBeUndefined();
		expect(room({ a: { money: 100, mana: 4 } }).seatStats).toEqual({ a: { mana: 4 } });
	});
});
