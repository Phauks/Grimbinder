import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { NominationVoteHostView } from '#lib/core/sync/room-nomination-vote.ts';
import { votesHeard } from './vote-sounds.ts';

const seats = (...ids: string[]) => ids as SeatId[];
const [a, b, c] = seats('a', 'b', 'c');
const vote: NominationVoteHostView = {
	voteId: 'v1',
	gameId: 'g1',
	nominator: a,
	nominee: c,
	counting: 'sequence',
	order: [a, b, c],
	counted: 0,
	hands: []
};
const quiet = { raised: [], counted: false, enough: false };

describe('votes heard', () => {
	it('a hand going up is heard by its player, and going down by nobody', () => {
		const up = { ...vote, hands: [b] };
		expect(votesHeard(vote, up)).toEqual({ raised: [b], counted: false, enough: false });
		expect(votesHeard(up, vote)).toEqual(quiet);
	});

	it('the count is heard at each raised hand, not at the others or on its way back', () => {
		const up = { ...vote, hands: [b] };
		const at = (counted: number) => ({ ...up, counted });
		expect(votesHeard(at(0), at(1))).toEqual(quiet);
		expect(votesHeard(at(1), at(2))).toEqual({ raised: [], counted: true, enough: false });
		expect(votesHeard(at(2), at(1))).toEqual(quiet);
	});

	it('hands counted together are heard once counted, and none before', () => {
		const together: NominationVoteHostView = { ...vote, counting: 'together' };
		const up = { ...together, hands: [a, b] };
		expect(votesHeard(together, up)).toEqual(quiet);
		expect(votesHeard(up, { ...up, counted: 3 })).toEqual({
			raised: [],
			counted: true,
			enough: false
		});
		expect(votesHeard(together, { ...together, counted: 3 })).toEqual(quiet);
	});

	it('the hand that makes enough votes is heard as that, once', () => {
		const up = { ...vote, hands: [a, b, c], needed: 2 };
		const at = (counted: number) => ({ ...up, counted });
		expect(votesHeard(at(0), at(1)).enough).toBe(false);
		expect(votesHeard(at(1), at(2)).enough).toBe(true);
		expect(votesHeard(at(2), at(3))).toEqual({ raised: [], counted: true, enough: false });
		// A hand worth two votes gets there sooner; with no number to reach, none is enough.
		const worth = { [a]: 2 };
		expect(votesHeard({ ...at(0), worth }, { ...at(1), worth }).enough).toBe(true);
		expect(
			votesHeard({ ...at(1), needed: undefined }, { ...at(2), needed: undefined }).enough
		).toBe(false);
	});

	it('a secret vote is silent', () => {
		const secret: NominationVoteHostView = { ...vote, secret: true };
		expect(votesHeard(secret, { ...secret, hands: [a] })).toEqual(quiet);
		expect(votesHeard({ ...secret, hands: [a] }, { ...secret, hands: [a], counted: 3 })).toEqual(
			quiet
		);
	});

	it('a vote already open when the board loads, or a new one, is silent', () => {
		const up = { ...vote, hands: [a], counted: 2 };
		expect(votesHeard(undefined, up)).toEqual(quiet);
		expect(votesHeard({ ...up, voteId: 'v0' }, up)).toEqual(quiet);
		expect(votesHeard(up, undefined)).toEqual(quiet);
	});
});
