import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PlayerView } from '#lib/core/sync/room.ts';
import { asFollowed, followedName, followersIn, shownSeat } from './followed-view.ts';

const [S1, S2] = ['s1', 's2'] as SeatId[];
const view = {
	type: 'player-view',
	me: { memberId: 'dana' },
	takenSeats: [S1, S2],
	guesses: [],
	messages: [{ id: 'own', memberId: 'dana', text: 'Mine', at: 1 }],
	public: { seats: [{ seatId: S1, seatNumber: 1, dead: false }] }
} as unknown as PlayerView;
const following: PlayerView = {
	...view,
	following: { memberId: 'ana', seatId: S1, name: 'Ana', since: 5, shares: [], roleUntil: 9 }
};

describe('a follower’s screen', () => {
	it('is the followed player’s, with nothing of the follower’s own left on it', () => {
		const shown = asFollowed(following);
		expect(shown).toMatchObject({ roleUntil: 9, me: { memberId: 'dana' } });
		expect(shown.messages).toBeUndefined();
		expect(shown.guesses).toBeUndefined();
		expect(shownSeat(shown)).toBe(S1);
		expect(followedName(shown)).toBe('Ana');
	});

	it('is left alone for anyone else', () => {
		expect(asFollowed(view)).toBe(view);
		expect(shownSeat(view)).toBeUndefined();
		expect(followedName(view)).toBeUndefined();
	});

	it('names who follows a seat now, not who did', () => {
		const now = { follower: 'dana', player: 'ana', since: 5, seatId: S1 };
		const before = { follower: 'eli', player: 'ana', since: 2, until: 3 };
		expect(followersIn([before, now], S1)).toEqual([now]);
		expect(followersIn([before, now], S2)).toEqual([]);
		expect(followersIn(undefined, S1)).toEqual([]);
	});
});
