import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import { voteTally, type VoteSeat } from './vote-tally.ts';

const id = (n: number) => `s${n}` as SeatId;
const seats: VoteSeat[] = Array.from({ length: 8 }, (_, i) => ({
	seatId: id(i),
	name: String(i),
	dead: i < 2
}));
const vote = { needed: 3, nominee: id(5) };

describe('what the sign beside the clock says', () => {
	it('counts who is alive out of who is in the game', () => {
		expect(voteTally(vote, seats)).toEqual({ needed: 3, alive: 6, total: 8 });
		const gone = seats.map((seat, i) => ({ ...seat, notInPlay: i === 0 || i === 7 }));
		expect(voteTally(vote, gone)).toEqual({ needed: 3, alive: 5, total: 6 });
	});

	it('names who is on the block when it takes one more than their votes', () => {
		const block = { seatId: id(3), votes: 3 };
		expect(voteTally({ ...vote, needed: 4 }, seats, block)).toMatchObject({ beats: id(3) });
		// Their votes don't set the number: it is the fewest that count.
		expect(voteTally(vote, seats, { ...block, votes: 1 })).not.toHaveProperty('beats');
		expect(voteTally({ needed: 4, nominee: id(3) }, seats, block)).not.toHaveProperty('beats');
	});

	it('says nothing of the votes needed in a secret vote, or one only counted', () => {
		const block = { seatId: id(3), votes: 2 };
		expect(voteTally({ ...vote, hidden: true }, seats, block)).toEqual({ alive: 6, total: 8 });
		expect(voteTally({ nominee: id(5) }, seats, block)).toEqual({ alive: 6, total: 8 });
	});
});
