import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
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
	seat,
	setName,
	townView,
	voteOrder,
	type RoomState
} from './room.ts';
import { STORYTELLER } from './room-voice.ts';

const s = (id: string) => id as SeatId;
const SEATS = ['s1', 's2', 's3', 's4'].map(s);

function table(seats: readonly SeatId[] = SEATS): PublicGameState {
	return {
		seats: seats.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false })),
		today: { nominations: [], executions: [] }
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

	it('lets the Storyteller raise any hand, at any time', () => {
		const r = send(count(open({ barred: [SEATS[3]] }), 4), STORYTELLER, {
			type: 'nomination-hand',
			voteId: 'v1',
			seatId: SEATS[3],
			up: true
		});
		expect(countedHands(r.nominationVote!)).toEqual(['s4']);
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
