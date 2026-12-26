import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { NominationOffer } from './room-nomination-vote.ts';
import { nightInfoHostView, nightInfoMessage, nightInfoPlayerView } from './room-night-info.ts';
import type { ClientMessage } from './room-protocol.ts';
import { STORYTELLER } from './room-voice.ts';
import { hostView, newRoom, publishTable, type RoomState } from './room.ts';
import { minutesLeft, type PlanDoes } from './slow-plans.ts';
import {
	followSlowGame,
	moveSlowEnd,
	nextSlowMoment,
	passSlowMoment,
	slowMessage,
	slowPlayView
} from './slow-room.ts';

const HOUR = 3_600_000;
const [ANA, BEN, CAT, DEV] = ['ana', 'ben', 'cat', 'dev'] as SeatId[];
const ALL = [ANA, BEN, CAT, DEV];
/** The day lasts two days, so nominations close 36 hours in. */
const END = 48 * HOUR;
const CLOSE = 36 * HOUR;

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

function publish(
	room: RoomState,
	offer: Partial<NominationOffer> = {},
	now: { kind: 'day' | 'night'; number: number } = { kind: 'day', number: 1 },
	at = 0
): RoomState {
	const seats = ALL.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false }));
	const table = publishTable(
		room,
		{
			type: 'publish',
			gameId: 'g1',
			state: { seats, now, slow: { days: 2, nights: 1 } },
			nominating: { ...OFFER, ...offer }
		},
		new Set(ALL)
	);
	return followSlowGame(table, at);
}

const says = (room: RoomState, by: string, message: ClientMessage) =>
	slowMessage(room, by, message)!;
const plans = (room: RoomState, by: SeatId, plan: PlanDoes, id = `${by}-plan`) =>
	says(room, by, { type: 'plan', id, plan });
const votes = (room: RoomState, by: SeatId, voteId = 'on-dev', up = true) =>
	says(room, by, { type: 'raise-hand', voteId, up });
const hands = (room: RoomState, voteId = 'on-dev') =>
	room.slowVotes?.votes.find((v) => v.voteId === voteId)?.hands;
const mine = (room: RoomState, seatId: SeatId) => slowPlayView(room, seatId)?.plans;

/** Ana has nominated Dev; each player's member id is their seat's. */
function start(offer?: Partial<NominationOffer>): RoomState {
	const members = ALL.map((seatId) => ({ memberId: seatId, seatId, name: seatId }));
	const room = { ...publish(newRoom('hash'), offer), members };
	return says(room, ANA, { type: 'nominate', voteId: 'on-dev', nominee: DEV });
}

describe('what a player of a slow game plans ahead', () => {
	it('takes a vote back an hour before the day ends, with nobody there', () => {
		let room = votes(start(), BEN);
		room = plans(room, BEN, { does: 'take-back', voteId: 'on-dev', when: 60 });
		// Nominations close first.
		expect(nextSlowMoment(room)).toBe(CLOSE);
		room = passSlowMoment(room, CLOSE);
		expect(hands(room)).toEqual([BEN]);
		// Then whoever hasn't voted is told that the day ends soon.
		expect(nextSlowMoment(room)).toBe(END - 3 * HOUR);
		room = passSlowMoment(room, END - 3 * HOUR);
		expect(nextSlowMoment(room)).toBe(END - HOUR);
		room = passSlowMoment(room, END - HOUR);
		expect(hands(room)).toEqual([]);
		expect(mine(room, BEN)).toMatchObject([{ does: 'take-back', done: 'yes' }]);
		// It runs once: a vote given after it stays.
		room = passSlowMoment(votes(room, BEN), END);
		expect(hands(room)).toEqual([BEN]);
		expect(room.stage?.over).toBe(true);
	});

	it('runs as the day ends, also when the Storyteller ends it sooner', () => {
		const room = plans(start(), CAT, { does: 'vote', voteId: 'on-dev', when: 0 });
		expect(hands(passSlowMoment(room, END))).toEqual([CAT]);
		const ended = moveSlowEnd(room, HOUR, HOUR);
		expect(ended.stage?.over).toBe(true);
		expect(hands(ended)).toEqual([CAT]);
		// More time moves the plan along.
		const longer = moveSlowEnd(room, END + 24 * HOUR, HOUR);
		expect(hands(passSlowMoment(longer, END))).toEqual([]);
		expect(hands(passSlowMoment(longer, END + 24 * HOUR))).toEqual([CAT]);
	});

	it('goes by its condition as things stand at that moment', () => {
		let room = says(start(), BEN, { type: 'nominate', voteId: 'on-cat', nominee: CAT });
		room = votes(votes(room, BEN), CAT, 'on-cat');
		const back = { does: 'take-back', voteId: 'on-dev', when: 0 } as const;
		const most = plans(room, BEN, { ...back, onlyIf: { kind: 'most' } });
		// A tie is not the most.
		expect(hands(passSlowMoment(most, END))).toEqual([BEN]);
		expect(mine(passSlowMoment(most, END), BEN)).toMatchObject([{ done: 'no' }]);
		expect(hands(passSlowMoment(votes(most, ANA), END))).toEqual([ANA]);

		const voted = plans(room, BEN, { ...back, onlyIf: { kind: 'voted', seatId: ANA } });
		expect(hands(passSlowMoment(voted, END))).toEqual([BEN]);
		expect(hands(passSlowMoment(votes(voted, ANA), END))).toEqual([ANA]);
	});

	it('votes once the vote is one short', () => {
		const short = { does: 'vote', voteId: 'on-dev', when: 'short' } as const;
		let room = plans(publish(start(), { needed: 3 }), CAT, short);
		room = votes(room, ANA);
		expect(hands(room)).toEqual([ANA]);
		room = votes(room, BEN);
		expect(hands(room)).toEqual([ANA, BEN, CAT]);
		// One that is short already votes at once, and a planned vote sets off the next.
		expect(hands(plans(votes(start(), ANA), CAT, short))).toEqual([ANA, CAT]);
		const chain = plans(plans(start(), CAT, short), BEN, {
			does: 'vote',
			voteId: 'on-dev',
			when: 0
		});
		expect(hands(passSlowMoment(chain, END))).toEqual([BEN, CAT]);
	});

	it('nominates before nominations close, in seat order', () => {
		const nominate = { does: 'nominate', nominee: ANA, when: 0 } as const;
		let room = plans(plans(start(), CAT, nominate), BEN, nominate);
		room = passSlowMoment(room, CLOSE);
		expect(room.stage?.late).toBe(true);
		// Ben sits before Cat, and Ana can be nominated once.
		expect(room.slowVotes?.votes.at(-1)).toMatchObject({ nominator: BEN, nominee: ANA });
		expect(room.slowVotes?.votes).toHaveLength(2);
		expect(mine(room, BEN)).toMatchObject([{ done: 'yes' }]);
		expect(mine(room, CAT)).toMatchObject([{ done: 'no' }]);
	});

	it('answers the Storyteller’s question at night', () => {
		let room = plans(start(), BEN, { does: 'answer', seats: [CAT] });
		const ask = (id: string, count = 1): ClientMessage => ({
			type: 'night-info',
			id,
			seatId: BEN,
			info: { kind: 'ask', count }
		});
		// Not one asked by day.
		expect(nightInfoHostView(nightInfoMessage(room, STORYTELLER, ask('i0'))!)).toMatchObject([
			{ id: 'i0' }
		]);
		room = publish(room, {}, { kind: 'night', number: 2 }, END);
		expect(mine(room, BEN)).toMatchObject([{ does: 'answer', seats: [CAT] }]);
		// A question for two players is one to answer by hand.
		const two = nightInfoMessage(room, STORYTELLER, ask('i1', 2))!;
		expect(nightInfoPlayerView(two, BEN)).toMatchObject({ kind: 'ask', count: 2 });
		const asked = nightInfoMessage(room, STORYTELLER, ask('i2'))!;
		expect(nightInfoHostView(asked)).toMatchObject([{ id: 'i2', answer: [CAT] }]);
		expect(nightInfoPlayerView(asked, BEN)).toBeUndefined();
		// Once: the next question is asked.
		const again = nightInfoMessage(asked, STORYTELLER, ask('i3'))!;
		expect(nightInfoPlayerView(again, BEN)).toMatchObject({ id: 'i3' });
		expect(mine(publish(room, {}, { kind: 'day', number: 2 }, 2 * END), BEN)).toBeUndefined();
	});

	it('is its player’s alone, to drop too', () => {
		const room = plans(start(), BEN, { does: 'answer', seats: [CAT] });
		expect(mine(room, CAT)).toBeUndefined();
		expect(slowPlayView(room)?.plans).toBeUndefined();
		expect(JSON.stringify(hostView(room))).not.toContain('ben-plan');
		expect(says(room, CAT, { type: 'drop-plan', id: 'ben-plan' })).toBe(room);
		expect(mine(says(room, BEN, { type: 'drop-plan', id: 'ben-plan' }), BEN)).toBeUndefined();
		// Someone else in the seat gets none of it.
		const members = room.members.map((m) => (m.seatId === BEN ? { ...m, memberId: 'eve' } : m));
		expect(mine({ ...room, members }, BEN)).toBeUndefined();
	});

	it('goes with its day, its vote and its game', () => {
		const room = plans(start(), BEN, { does: 'vote', voteId: 'on-dev', when: 0 });
		expect(publish(room, {}, { kind: 'night', number: 2 }, END).slowPlans).toBeUndefined();
		const gone = says(room, STORYTELLER, { type: 'close-nomination-vote', voteId: 'on-dev' });
		expect(gone.slowPlans).toBeUndefined();
	});

	it('takes nothing the player couldn’t do, and asks nothing of a secret vote', () => {
		const room = start();
		const vote = { does: 'vote', voteId: 'on-dev', when: 0 } as const;
		expect(plans(room, BEN, { ...vote, voteId: 'none' })).toBe(room);
		expect(plans(room, BEN, { ...vote, when: 7 as 0 })).toBe(room);
		expect(plans(room, BEN, { ...vote, onlyIf: { kind: 'not-nominated' } })).toBe(room);
		// Ana has nominated today, and Dev has been nominated.
		expect(plans(room, ANA, { does: 'nominate', nominee: BEN, when: 0 })).toBe(room);
		expect(plans(room, BEN, { does: 'nominate', nominee: DEV, when: 0 })).toBe(room);
		expect(plans(room, BEN, { does: 'answer', seats: [CAT, CAT] })).toBe(room);
		const secret = start({ secret: true });
		expect(plans(secret, BEN, { ...vote, onlyIf: { kind: 'most' } })).toBe(secret);
		expect(plans(secret, BEN, { ...vote, when: 'short' })).toBe(secret);
		expect(hands(passSlowMoment(plans(secret, BEN, vote), END))).toEqual([BEN]);
		// A barred player's plan does nothing.
		const barred = publish(plans(room, BEN, vote), { barred: [BEN] });
		expect(hands(passSlowMoment(barred, END))).toEqual([]);
	});

	it('offers only the times still to come', () => {
		const day = { startedAt: 0, endsAt: END };
		expect(minutesLeft('vote', day, 0)).toEqual([0, 15, 60, 180, 720]);
		expect(minutesLeft('vote', day, END - 2 * HOUR)).toEqual([0, 15, 60]);
		expect(minutesLeft('nominate', day, CLOSE - 2 * HOUR)).toEqual([0, 15, 60]);
		expect(minutesLeft('nominate', day, CLOSE)).toEqual([]);
	});
});
