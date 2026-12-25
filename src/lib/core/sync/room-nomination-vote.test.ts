import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PlayersPhase } from '#lib/core/rules/game-phase.ts';
import type { PublicGameState } from './public-projection.ts';
import type { ClientMessage } from './room-protocol.ts';
import {
	countedHands,
	gameOver,
	hostView,
	join,
	newRoom,
	nominationVoteMessage,
	playerView,
	publish,
	publishTable,
	seat,
	setName,
	townView,
	voteOrder,
	type RoomState
} from './room.ts';
import { nominationVoteView, votesOfHands, type NominationOffer } from './room-nomination-vote.ts';
import { STORYTELLER } from './room-voice.ts';

const s = (id: string) => id as SeatId;
const SEATS = ['s1', 's2', 's3', 's4'].map(s);

function table(
	seats: readonly SeatId[] = SEATS,
	now: PlayersPhase = { kind: 'day', number: 1 }
): PublicGameState {
	return {
		now,
		seats: seats.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false }))
	};
}

/** Four seats; Ana, Bo and Cy sit in the first three, and nobody's phone is in the fourth. */
function room(): RoomState {
	let r = publish(newRoom('hash'), 'g1', table());
	['ana', 'bo', 'cy'].forEach((id, i) => {
		r = seat(setName(join(r, id)!, id, { name: id }), id, SEATS[i]);
	});
	return join(r, 'watcher')!;
}

const send = (r: RoomState, by: string, message: ClientMessage) =>
	nominationVoteMessage(r, by, message) ?? r;
const open = (more: Partial<Extract<ClientMessage, { type: 'open-nomination-vote' }>> = {}) =>
	send(room(), STORYTELLER, {
		type: 'open-nomination-vote',
		voteId: 'v1',
		nominator: SEATS[0],
		nominee: SEATS[1],
		counting: 'sequence',
		order: voteOrder(SEATS, SEATS[1]),
		...more
	});
const hand = (r: RoomState, by: string, up = true, voteId = 'v1') =>
	send(r, by, { type: 'raise-hand', voteId, up });
const count = (r: RoomState, counted: number) =>
	send(r, STORYTELLER, { type: 'move-nomination-vote', voteId: 'v1', counted });
const handsSeen = (r: RoomState, by: string) => playerView(r, by).nominationVote?.hands;

describe('a vote on a nomination', () => {
	it('goes clockwise and ends with the nominated player', () => {
		// https://wiki.bloodontheclocktower.com/Glossary, "Vote":
		// "The votes are tallied clockwise, ending with the nominated player."
		expect(voteOrder(SEATS, SEATS[1])).toEqual(['s3', 's4', 's1', 's2']);
	});

	it('shows raised hands to every phone, the Storyteller and Public Town', () => {
		const r = hand(hand(open(), 'ana'), 'cy');
		expect(handsSeen(r, 'bo')).toEqual(['s1', 's3']);
		expect(handsSeen(r, 'watcher')).toEqual(['s1', 's3']);
		expect(townView(r).nominationVote?.hands).toEqual(['s1', 's3']);
		expect(hostView(r).nominationVote?.hands).toEqual(['s1', 's3']);
		expect(handsSeen(hand(r, 'ana', false), 'bo')).toEqual(['s3']);
	});

	it('counts a hand as it is when the count reaches it, and locks it there', () => {
		// https://wiki.bloodontheclocktower.com/Rules_Explanation: "if your hand is up when I get
		// to you, that's a vote, and if your hand is down, that's not a vote."
		let r = count(hand(open(), 'cy'), 1);
		expect(hand(r, 'cy', false)).toBe(r);
		r = count(hand(r, 'ana'), 2);
		expect(countedHands(r.nominationVote!)).toEqual(['s3']);
		r = count(hand(r, 'ana', false), 3);
		expect(hand(r, 'ana')).toBe(r);
		expect(countedHands(r.nominationVote!)).toEqual(['s3']);
		// Going back lets them change it again.
		expect(count(r, 0).nominationVote?.hands).toEqual(['s3']);
		expect(hand(count(r, 0), 'ana')).not.toBe(r);
	});

	it('lets a phone raise its own seat’s hand only, in the open vote only', () => {
		const r = open({ barred: [SEATS[2]] });
		expect(hand(r, 'watcher')).toBe(r);
		expect(hand(r, 'cy')).toBe(r);
		expect(hand(r, 'ana', true, 'old')).toBe(r);
		expect(hand(room(), 'ana').nominationVote).toBeUndefined();
		const sneaky = { type: 'nomination-hand', voteId: 'v1', seatId: SEATS[1], up: true } as const;
		expect(send(r, 'ana', sneaky)).toBe(r);
		expect(send(r, 'ana', { type: 'move-nomination-vote', voteId: 'v1', counted: 4 })).toBe(r);
		expect(send(r, 'ana', { type: 'close-nomination-vote' })).toBe(r);
	});

	it('goes on to the defence on the Storyteller’s word alone', () => {
		const on = { type: 'nomination-defence', voteId: 'v1' } as const;
		const r = open();
		expect(playerView(r, 'ana').nominationVote?.defending).toBeUndefined();
		expect(send(r, 'ana', on)).toBe(r);
		expect(send(r, STORYTELLER, { ...on, voteId: 'old' })).toBe(r);
		const next = send(r, STORYTELLER, on);
		expect(playerView(next, 'ana').nominationVote?.defending).toBe(true);
		expect(send(next, STORYTELLER, on)).toBe(next);
	});

	it('lets the Storyteller raise any hand, at any time', () => {
		const r = send(count(open({ barred: [SEATS[3]] }), 4), STORYTELLER, {
			type: 'nomination-hand',
			voteId: 'v1',
			seatId: SEATS[3],
			up: true
		});
		expect(countedHands(r.nominationVote!)).toEqual(['s4']);
	});

	describe('a hand that isn’t worth one vote', () => {
		// https://wiki.bloodontheclocktower.com/Bureaucrat and /Thief: their marked player's vote is
		// counted as three, or takes one away, "out loud, as normal".
		const worth = { [SEATS[2]]: 3, [SEATS[0]]: -1 };
		const told = (r: RoomState, by = 'bo') => playerView(r, by).nominationVote?.worth;
		const up = (r: RoomState) => hand(hand(r, 'cy'), 'ana');

		it('is told to the town only as it is counted', () => {
			const r = up(open({ worth }));
			expect(hostView(r).nominationVote?.worth).toEqual(worth);
			expect(told(r)).toBeUndefined();
			expect(told(r, 'cy')).toBeUndefined();
			expect(told(count(r, 1))).toEqual({ s3: 3 });
			expect(townView(count(r, 1)).nominationVote?.worth).toEqual({ s3: 3 });
			expect(told(count(r, 3))).toEqual({ s3: 3, s1: -1 });
		});

		it('is never told of a hand that stayed down, or in a secret vote', () => {
			expect(told(count(open({ worth }), 4))).toBeUndefined();
			expect(told(count(up(open({ worth, secret: true })), 4))).toBeUndefined();
			const together = up(open({ worth, counting: 'together' }));
			expect(told(together)).toBeUndefined();
			expect(told(count(together, 4))).toEqual(worth);
		});

		it('adds up to what the Storyteller counts', () => {
			const r = count(hand(up(open({ worth })), 'bo'), 4);
			expect(votesOfHands(r.nominationVote!, countedHands(r.nominationVote!))).toBe(3);
		});

		it('keeps only whole numbers, for seats in the vote', () => {
			const bad = { s1: 1.5, s2: 1000, s3: 3, s9: 2, s4: '2' } as unknown as typeof worth;
			expect(open({ worth: bad }).nominationVote?.worth).toEqual({ s3: 3 });
		});
	});

	it('opens with no nominator when the Storyteller nominates, not with an unknown one', () => {
		// https://wiki.bloodontheclocktower.com/Bishop: "Only the Storyteller can nominate."
		const r = open({ nominator: undefined });
		expect(playerView(r, 'ana').nominationVote).toMatchObject({ nominee: 's2' });
		expect(r.nominationVote).not.toHaveProperty('nominator');
		expect(publish(r, 'g1', table()).nominationVote).toEqual(r.nominationVote);
		expect(open({ nominator: s('s9') }).nominationVote).toBeUndefined();
	});

	it('hides others’ hands in a vote counted together until the count', () => {
		let r = hand(hand(open({ counting: 'together' }), 'ana'), 'bo');
		expect(playerView(r, 'ana').nominationVote).toMatchObject({ hands: ['s1'], hidden: true });
		expect(handsSeen(r, 'cy')).toEqual([]);
		expect(townView(r).nominationVote?.hands).toEqual([]);
		expect(hostView(r).nominationVote?.hands).toEqual(['s1', 's2']);
		expect(count(r, 2)).toBe(r);
		r = count(r, 4);
		expect(handsSeen(r, 'cy')).toEqual(['s1', 's2']);
		expect(playerView(r, 'cy').nominationVote?.hidden).toBeUndefined();
	});

	it('never tells a phone the hands of a secret vote, even once counted', () => {
		const r = count(hand(hand(open({ secret: true }), 'ana'), 'bo'), 4);
		expect(handsSeen(r, 'ana')).toEqual(['s1']);
		expect(townView(r).nominationVote).toMatchObject({ hands: [], hidden: true });
		expect(JSON.stringify(playerView(r, 'cy').nominationVote)).not.toContain('secret');
		expect(hostView(r).nominationVote?.hands).toEqual(['s1', 's2']);
	});

	it('ends with the game, a new game, and when its nominated player leaves the table', () => {
		const r = hand(open(), 'ana');
		expect(gameOver(r, 'g1').nominationVote).toBeUndefined();
		expect(publish(r, 'g2', table()).nominationVote).toBeUndefined();
		expect(publish(r, 'g1', table([SEATS[0], SEATS[2]])).nominationVote).toBeUndefined();
		// Someone else leaving only takes them out of the count.
		const less = publish(count(r, 1), 'g1', table([SEATS[0], SEATS[1], SEATS[3]]));
		expect(less.nominationVote).toMatchObject({ order: ['s4', 's1', 's2'], counted: 0 });
		expect(less.nominationVote?.hands).toEqual(['s1']);
	});

	// Trevor, 2026-12-23: "Game allows nomination when not in day phase".
	it('opens by day only, and ends as night falls', () => {
		const opened = open();
		const vote = opened.nominationVote!;
		for (const now of [{ kind: 'setup' }, { kind: 'night', number: 1 }] as const) {
			const r = publish(room(), 'g1', table(SEATS, now));
			const again = send(r, STORYTELLER, { ...vote, type: 'open-nomination-vote', secret: false });
			expect(again).toBe(r);
			expect(publish(open(), 'g1', table(SEATS, now)).nominationVote).toBeUndefined();
		}
		const town = publish(opened, 'g1', table(SEATS, { kind: 'town', number: 1 }));
		expect(town.nominationVote).toEqual(vote);
	});

	it('ignores a vote on seats that are not at the table, and values that make no sense', () => {
		expect(open({ nominee: s('gone') }).nominationVote).toBeUndefined();
		expect(open({ order: [] }).nominationVote).toBeUndefined();
		const r = open();
		expect(count(r, 5)).toBe(r);
		expect(count(r, -1)).toBe(r);
		expect(count(r, 1.5)).toBe(r);
		expect(send(r, STORYTELLER, { type: 'close-nomination-vote' }).nominationVote).toBeUndefined();
	});
});

describe('the 3, 2, 1 at the start of a nomination', () => {
	it('tells each device how much of it is left, then no more of it', () => {
		const r = open();
		const { openedAt } = r.nominationVote!;
		const left = (after: number) => nominationVoteView(r, undefined, openedAt + after)?.startsIn;
		expect([0, 1200, 3000, 60_000].map(left)).toEqual([3000, 1800, undefined, undefined]);
		// A clock put back never makes it longer.
		expect(left(-5000)).toBe(3000);
		expect(JSON.stringify([playerView(r, 'ana'), hostView(r)])).not.toContain('openedAt');
	});
});

describe('what came of a vote', () => {
	const outcome = { result: 'short', before: SEATS[2] } as const;
	const said = (r: RoomState, by = STORYTELLER) =>
		send(r, by, { type: 'nomination-outcome', voteId: 'v1', outcome });
	const counted = (more = {}) => count(hand(open(more), 'cy'), 4);

	it('is told to everyone once the count is over, with the hands as they were', () => {
		const early = open();
		expect(said(early)).toBe(early);
		const r = counted();
		expect(said(r, 'ana')).toBe(r);
		const over = said(r);
		for (const view of [playerView(over, 'bo'), townView(over), hostView(over)])
			expect(view.nominationVote).toMatchObject({ outcome, hands: ['s3'] });
		// It is over: nothing moves it on any more.
		expect(count(over, 1)).toBe(over);
	});

	it('of a secret vote is the Storyteller’s alone', () => {
		const over = said(counted({ secret: true }));
		expect(hostView(over).nominationVote?.outcome).toEqual(outcome);
		expect(JSON.stringify([playerView(over, 'bo'), townView(over)])).not.toContain('outcome');
	});

	it('makes room for the next nomination, and closing it leaves that one open', () => {
		const offer = {
			by: [SEATS[0]],
			of: [SEATS[3]],
			counting: 'sequence' as const,
			seats: SEATS,
			barred: [],
			secret: false
		};
		const over = publishTable(
			said(counted()),
			{ type: 'publish', gameId: 'g1', state: table(), nominating: offer },
			new Set()
		);
		expect(playerView(over, 'ana').nominate).toEqual(['s4']);
		const next = send(over, 'ana', { type: 'nominate', voteId: 'v2', nominee: SEATS[3] });
		expect(next.nominationVote).toMatchObject({ voteId: 'v2', counted: 0 });
		expect(next.nominationVote).not.toHaveProperty('outcome');
		const close = (voteId: string) =>
			send(next, STORYTELLER, { type: 'close-nomination-vote', voteId });
		expect(close('v1')).toBe(next);
		expect(close('v2').nominationVote).toBeUndefined();
	});
});

describe('a nomination a player makes from their own device', () => {
	const offer = {
		by: [SEATS[0], SEATS[2]],
		of: [SEATS[1], SEATS[2]],
		counting: 'sequence' as const,
		seats: SEATS,
		barred: [SEATS[3]],
		needed: 2,
		secret: false
	};
	const told = (r: RoomState, nominating?: NominationOffer) =>
		publishTable(
			r,
			{ type: 'publish', gameId: 'g1', state: table(), ...(nominating ? { nominating } : {}) },
			new Set()
		);
	const nominate = (r: RoomState, by: string, nominee: SeatId) =>
		send(r, by, { type: 'nominate', voteId: 'v9', nominee });

	it('opens the vote for everyone at once, with nothing from the Storyteller', () => {
		const r = nominate(told(room(), offer), 'ana', SEATS[1]);
		expect(playerView(r, 'cy').nominationVote).toEqual({
			voteId: 'v9',
			nominator: 's1',
			nominee: 's2',
			counting: 'sequence',
			order: ['s3', 's4', 's1', 's2'],
			barred: ['s4'],
			needed: 2,
			counted: 0,
			hands: [],
			startsIn: expect.any(Number)
		});
		// The Storyteller's device records it, and only the Storyteller moves the count.
		expect(hostView(r).nominationVote?.byPlayer).toBe(true);
		expect(send(r, 'ana', { type: 'move-nomination-vote', voteId: 'v9', counted: 1 })).toBe(r);
	});

	it('tells a phone only whom it may nominate itself', () => {
		const r = told(room(), { ...offer, secret: true });
		expect(playerView(r, 'ana').nominate).toEqual(['s2', 's3']);
		expect(playerView(r, 'bo').nominate).toEqual([]);
		expect(playerView(r, 'watcher').nominate).toBeUndefined();
		expect(JSON.stringify([playerView(r, 'ana'), townView(r)])).not.toMatch(/secret|nominating/);
	});

	it('tells every seated player while the Storyteller has yet to open nominations', () => {
		const r = told(room(), { ...offer, by: [], closed: true });
		expect(playerView(r, 'ana')).toMatchObject({ nominate: [], nominationsClosed: true });
		expect(playerView(r, 'watcher').nominationsClosed).toBeUndefined();
		expect(nominate(r, 'ana', SEATS[1])).toBe(r);
		expect(playerView(told(r, offer), 'ana').nominationsClosed).toBeUndefined();
	});

	it('is refused for a player who may not, for someone not offered, and during a vote', () => {
		const r = told(room(), offer);
		expect(nominate(r, 'bo', SEATS[1])).toBe(r);
		expect(nominate(r, 'watcher', SEATS[1])).toBe(r);
		expect(nominate(r, 'ana', SEATS[3])).toBe(r);
		const open = nominate(r, 'ana', SEATS[1]);
		expect(playerView(open, 'cy').nominate).toEqual([]);
		expect(nominate(open, 'cy', SEATS[1])).toBe(open);
	});

	it('is refused out of the day, whatever the Storyteller’s device offers', () => {
		for (const now of [{ kind: 'setup' }, { kind: 'night', number: 2 }] as const) {
			const state = table(SEATS, now);
			const message = { type: 'publish', gameId: 'g1', state, nominating: offer } as const;
			const r = publishTable(room(), message, new Set());
			expect(playerView(r, 'ana').nominate).toEqual([]);
			expect(nominate(r, 'ana', SEATS[1])).toBe(r);
		}
	});

	it('is not offered where the Storyteller records nominations, or once they no longer say so', () => {
		const r = told(told(room(), offer));
		expect(playerView(r, 'ana').nominate).toBeUndefined();
		expect(nominate(r, 'ana', SEATS[1])).toBe(r);
	});
});
