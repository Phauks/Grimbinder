import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { NominationOffer } from './room-nomination-vote.ts';
import type { ClientMessage } from './room-protocol.ts';
import { STORYTELLER } from './room-voice.ts';
import { newRoom, publishTable, type RoomState } from './room.ts';
import { followStage, moveStageEnd, passStageMoment } from './slow-stage.ts';
import { keepSlowVotes, slowNominees, slowVoteMessage, slowVotesView } from './slow-votes.ts';

const HOUR = 3_600_000;
const [ANA, BEN, CAT, DEV] = ['ana', 'ben', 'cat', 'dev'] as SeatId[];
const ALL = [ANA, BEN, CAT, DEV];

const OFFER: NominationOffer = {
	by: ALL,
	of: ALL,
	counting: 'sequence',
	seats: ALL,
	barred: [],
	needed: 2,
	secret: false,
	perDay: 1,
	nominatedOnce: true,
	left: {}
};

/** The table as the Storyteller's device sends it. */
function publish(
	room: RoomState,
	offer: Partial<NominationOffer> = {},
	now: { kind: 'day' | 'night'; number: number } = { kind: 'day', number: 1 }
): RoomState {
	const seats = ALL.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false }));
	const next = publishTable(
		room,
		{
			type: 'publish',
			gameId: 'g1',
			state: { seats, now, slow: { days: 2, nights: 1 } },
			nominating: { ...OFFER, ...offer }
		},
		new Set(ALL)
	);
	return keepSlowVotes(followStage(next, 0));
}

/** Each player's member id is their seat's. */
function start(offer?: Partial<NominationOffer>): RoomState {
	const members = ALL.map((seatId) => ({ memberId: seatId, seatId, name: seatId }));
	const room = publish(newRoom('hash'), offer);
	return { ...room, members };
}

const says = (room: RoomState, by: string, message: ClientMessage) =>
	slowVoteMessage(room, by, message)!;
const nominates = (room: RoomState, by: SeatId, nominee: SeatId) =>
	says(room, by, { type: 'nominate', voteId: `${by}-${nominee}`, nominee });
const votes = (room: RoomState, by: SeatId, voteId: string, up = true) =>
	says(room, by, { type: 'raise-hand', voteId, up });
const hands = (room: RoomState) => room.slowVotes?.votes.map((v) => v.hands);

describe('votes that stay open in a slow game', () => {
	it('are open side by side, with hands that go up and come down', () => {
		let room = nominates(nominates(start(), ANA, BEN), CAT, DEV);
		room = votes(votes(votes(room, ANA, 'ana-ben'), ANA, 'cat-dev'), BEN, 'ana-ben');
		expect(hands(room)).toEqual([[ANA, BEN], [ANA]]);
		room = votes(room, ANA, 'ana-ben', false);
		expect(hands(room)).toEqual([[BEN], [ANA]]);
		expect(slowVotesView(room, CAT)).toEqual({
			needed: 2,
			mayVote: true,
			votes: [
				{ voteId: 'ana-ben', nominator: ANA, nominee: BEN, hands: [BEN] },
				{ voteId: 'cat-dev', nominator: CAT, nominee: DEV, hands: [ANA] }
			]
		});
	});

	it('keep to the day’s limits with the Storyteller away', () => {
		const room = nominates(start(), ANA, BEN);
		expect(slowNominees(room, ANA)).toEqual([]);
		expect(nominates(room, ANA, CAT)).toBe(room);
		expect(slowNominees(room, CAT)).toEqual([ANA, CAT, DEV]);
		expect(nominates(room, CAT, BEN)).toBe(room);
		// A game with no limits has none here either.
		const free = nominates(start({ perDay: undefined, nominatedOnce: undefined }), ANA, BEN);
		expect(slowNominees(free, ANA)).toEqual(ALL);
	});

	it('take nominations until the day’s last quarter, and hands until it is over', () => {
		let room = nominates(start(), ANA, BEN);
		room = passStageMoment(room, 36 * HOUR);
		expect(slowNominees(room, CAT)).toEqual([]);
		expect(nominates(room, CAT, DEV)).toBe(room);
		room = votes(room, CAT, 'ana-ben');
		expect(hands(room)).toEqual([[CAT]]);
		room = passStageMoment(room, 48 * HOUR);
		expect(votes(room, DEV, 'ana-ben')).toBe(room);
		expect(slowVotesView(room, DEV)).toMatchObject({ over: true });
		expect(slowVotesView(room, DEV)?.mayVote).toBeUndefined();
		// More time opens them again.
		room = moveStageEnd(room, 50 * HOUR, 48 * HOUR);
		expect(hands(votes(room, DEV, 'ana-ben'))).toEqual([[CAT, DEV]]);
	});

	it('move a dead player’s last vote to the one they choose now', () => {
		let room = nominates(nominates(start({ left: { [DEV]: 1 } }), ANA, BEN), CAT, ANA);
		room = votes(votes(room, DEV, 'ana-ben'), DEV, 'cat-ana');
		expect(hands(room)).toEqual([[], [DEV]]);
	});

	it('lose the hands of a player who can no longer vote, until the day is over', () => {
		let room = nominates(nominates(start(), ANA, BEN), CAT, ANA);
		room = votes(votes(votes(room, DEV, 'ana-ben'), DEV, 'cat-ana'), CAT, 'ana-ben');
		// Dev dies, with one vote left; Cat has none to give.
		const died = publish(room, { barred: [CAT], left: { [DEV]: 1 } });
		expect(hands(died)).toEqual([[], [DEV]]);
		// Once over, the dead have spent theirs, and what was counted stays.
		const over = passStageMoment(room, 48 * HOUR);
		expect(hands(publish(over, { barred: [CAT, DEV] }))).toEqual([[DEV, CAT], [DEV]]);
	});

	it('are hidden from others when the vote is secret', () => {
		const room = votes(
			votes(nominates(start({ secret: true }), ANA, BEN), ANA, 'ana-ben'),
			CAT,
			'ana-ben'
		);
		expect(slowVotesView(room, CAT)?.votes[0]).toMatchObject({ hands: [CAT], hidden: true });
		expect(slowVotesView(room)?.votes[0]).toMatchObject({ hands: [], hidden: true });
	});

	it('are the Storyteller’s to open, change, take back and record', () => {
		let room = start();
		const host = (message: ClientMessage) => (room = says(room, STORYTELLER, message));
		const vote = { order: [BEN], counting: 'sequence' as const };
		host({ type: 'open-nomination-vote', voteId: 'x', nominee: BEN, ...vote });
		host({ type: 'nomination-hand', voteId: 'x', seatId: CAT, up: true });
		expect(room.slowVotes?.votes).toEqual([{ voteId: 'x', nominee: BEN, hands: [CAT] }]);
		host({ type: 'slow-votes-recorded' });
		expect(room.slowVotes?.recorded).toBeUndefined();
		room = passStageMoment(room, 48 * HOUR);
		host({ type: 'slow-votes-recorded' });
		expect(room.slowVotes?.recorded).toBe(48 * HOUR);
		host({ type: 'close-nomination-vote', voteId: 'x' });
		expect(room.slowVotes?.votes).toEqual([]);
	});

	it('go with their day, and are none at the usual pace', () => {
		const room = nominates(start(), ANA, BEN);
		expect(publish(room, {}, { kind: 'night', number: 2 }).slowVotes).toBeUndefined();
		expect(slowVotesView(publish(room, {}, { kind: 'day', number: 2 }))?.votes).toEqual([]);
		const usual = newRoom('hash');
		expect(slowVotesView(usual)).toBeUndefined();
		expect(slowNominees(usual, ANA)).toBeUndefined();
		expect(
			slowVoteMessage(usual, ANA, { type: 'raise-hand', voteId: 'x', up: true })
		).toBeUndefined();
	});
});
