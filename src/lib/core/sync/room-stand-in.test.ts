import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PublicGameState } from './public-projection.ts';
import {
	agreeStandIn,
	givesUpSeat,
	keepStandInOff,
	LIVE_AWAY_MS,
	mayStandIn,
	nextAwayMoment,
	offerStandIn,
	standInView,
	storytellerBack,
	storytellerLeft,
	SLOW_AWAY_MS,
	withoutOldCopy,
	withStandInCopy
} from './room-stand-in.ts';
import {
	gameOver,
	join,
	newRoom,
	publish,
	seat,
	setName,
	townView,
	type RoomState
} from './room.ts';
import type { SlowGame } from './slow-game.ts';

const SEATS = ['s1', 's2', 's3'] as SeatId[];
const LEFT = 1000;
const LATER = LEFT + SLOW_AWAY_MS;

/** Ana, Ben and Cat play; Dan and Eve watch. The Storyteller left at `LEFT`. */
function room(slow: SlowGame | null = { days: 2, nights: 1, standIn: true }): RoomState {
	return left(slow ? { slow } : {});
}

/** The same in a game played in an evening. */
const evening = () => left({ standIn: true });

function left(about: Partial<PublicGameState>): RoomState {
	const seats = SEATS.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false }));
	let r = publish(newRoom('hash'), 'g1', { seats, ...about });
	for (const name of ['ana', 'ben', 'cat', 'dan', 'eve'])
		r = setName(join(r, name)!, name, { name });
	['ana', 'ben', 'cat'].forEach((id, i) => (r = seat(r, id, SEATS[i])));
	return storytellerLeft(withStandInCopy(r), LEFT);
}

describe('someone running a slow game while its Storyteller is away', () => {
	it('is offered only after days away, in a game whose Storyteller allowed it', () => {
		expect(standInView(room(), 'dan', LATER - 1)).toBeUndefined();
		expect(standInView(room(), 'dan', LATER)).toEqual({ since: LEFT, mayOffer: true });
		expect(standInView(room(), 'ana', LATER)).toEqual({ since: LEFT });
		expect(standInView(room({ days: 2, nights: 1 }), 'dan', LATER)).toBeUndefined();
		expect(room(null).storytellerLeftAt).toBeUndefined();
	});

	it('hands the room over once more than half of the seated players agree', () => {
		let r = offerStandIn(room(), 'dan', true, LATER);
		expect(mayStandIn(r, 'dan', LATER)).toBe(false);
		r = agreeStandIn(r, 'ana', 'dan', true, LATER);
		expect(standInView(r, 'ana', LATER)).toMatchObject({
			offer: { name: 'dan', agreed: 1, needed: 2 },
			asked: { agreed: true }
		});
		expect(mayStandIn(r, 'dan', LATER)).toBe(false);
		// Agreeing twice counts once, and someone watching has no say.
		expect(agreeStandIn(r, 'ana', 'dan', true, LATER)).toBe(r);
		expect(agreeStandIn(r, 'eve', 'dan', true, LATER)).toBe(r);
		r = agreeStandIn(r, 'ben', 'dan', true, LATER);
		expect(mayStandIn(r, 'dan', LATER)).toBe(true);
		expect(mayStandIn(r, 'eve', LATER)).toBe(false);
		expect(standInView(r, 'dan', LATER)).toMatchObject({ take: true });
		// A yes can be taken back.
		expect(mayStandIn(agreeStandIn(r, 'ben', 'dan', false, LATER), 'dan', LATER)).toBe(false);
	});

	it('never takes a seated player, a second offer, or a yes meant for someone else', () => {
		expect(offerStandIn(room(), 'ana', true, LATER).standIn).toBeUndefined();
		const r = offerStandIn(room(), 'dan', true, LATER);
		expect(offerStandIn(r, 'eve', true, LATER)).toBe(r);
		expect(agreeStandIn(r, 'ana', 'eve', true, LATER)).toBe(r);
		expect(offerStandIn(r, 'dan', false, LATER).standIn).toBeUndefined();
		// Given a seat since, they would know too much.
		expect(standInView(seat(r, 'dan', SEATS[0]!), 'eve', LATER)?.offer).toBeUndefined();
	});

	it('ends when the Storyteller is back, or the game is over', () => {
		let r = offerStandIn(room(), 'dan', true, LATER);
		for (const id of ['ana', 'ben', 'cat']) r = agreeStandIn(r, id, 'dan', true, LATER);
		expect(mayStandIn(storytellerBack(r), 'dan', LATER)).toBe(false);
		expect(standInView(storytellerBack(r), 'dan', LATER)).toBeUndefined();
		expect(mayStandIn(gameOver(r, 'g1'), 'dan', LATER)).toBe(false);
		// The town's display hears nothing of it.
		expect(JSON.stringify(townView(r))).not.toContain('dan');
	});

	it('needs the game: nobody may offer while the room has no copy of it', () => {
		const { standInCopy, ...bare } = room();
		expect(standInCopy).toBe('g1');
		expect(standInView(bare, 'dan', LATER)).toBeUndefined();
		expect(offerStandIn(bare, 'dan', true, LATER)).toBe(bare);
	});

	it('counts the time away from the first moment, not from each device that leaves', () => {
		expect(storytellerLeft(room(), LATER).storytellerLeftAt).toBe(LEFT);
	});

	it('lets go of the copy when the game is over or another, or it is turned off', () => {
		const now = room();
		const { seats } = now.public!;
		const off = { seats, slow: { days: 2, nights: 1 } as const };
		expect(withoutOldCopy(now)).toBe(now);
		for (const next of [
			gameOver(now, 'g1'),
			publish(now, 'g2', now.public!),
			publish(now, 'g1', off)
		])
			expect(withoutOldCopy(next)).not.toHaveProperty('standInCopy');
		expect(withStandInCopy(gameOver(now, 'g1')).standInCopy).toBe('g1');
	});

	it('can be turned off during a game, but not on, as players joined without being told', () => {
		const slow: SlowGame = { days: 2, nights: 1 };
		const [on, off] = [room(), room(slow)];
		expect(keepStandInOff(off, on).public?.slow).toEqual(slow);
		expect(keepStandInOff(on, off)).toBe(off);
		expect(keepStandInOff(newRoom('hash'), on)).toBe(on);
	});
});

describe('someone running a game played in an evening while its Storyteller is away', () => {
	const SOON = LEFT + LIVE_AWAY_MS;
	/** Only the players' devices are here; Dan and Eve closed the app. */
	const PLAYERS = new Set(['ana', 'ben', 'cat']);

	it('is offered after three minutes, and says how long ago they left', () => {
		expect(standInView(evening(), 'dan', SOON - 1)).toBeUndefined();
		expect(standInView(evening(), 'dan', SOON + 5)).toEqual({
			since: LEFT,
			away: LIVE_AWAY_MS + 5,
			mayOffer: true
		});
	});

	it('rings once, when the three minutes are up', () => {
		expect(nextAwayMoment(evening(), LEFT)).toBe(SOON);
		expect(nextAwayMoment(evening(), SOON)).toBeUndefined();
		expect(nextAwayMoment(storytellerBack(evening()), LEFT)).toBeUndefined();
		expect(nextAwayMoment(gameOver(evening(), 'g1'), LEFT)).toBeUndefined();
		// Over days, no alarm of its own.
		expect(nextAwayMoment(room(), LEFT)).toBeUndefined();
	});

	it('lets a player offer only while nobody is watching', () => {
		expect(standInView(evening(), 'ana', SOON)?.mayOffer).toBeUndefined();
		expect(offerStandIn(evening(), 'ana', true, SOON).standIn).toBeUndefined();
		expect(standInView(evening(), 'ana', SOON, PLAYERS)?.mayOffer).toBe('seat');
		expect(offerStandIn(evening(), 'ana', true, SOON, PLAYERS).standIn).toEqual({
			memberId: 'ana',
			agreed: [],
			seated: true
		});
		// Never in a slow game, whoever is here.
		expect(offerStandIn(room(), 'ana', true, LATER, PLAYERS).standIn).toBeUndefined();
	});

	it('asks the other players about a player, who has no say', () => {
		let r = offerStandIn(evening(), 'ana', true, SOON, PLAYERS);
		expect(agreeStandIn(r, 'ana', 'ana', true, SOON)).toBe(r);
		expect(standInView(r, 'ana', SOON)?.asked).toBeUndefined();
		r = agreeStandIn(r, 'ben', 'ana', true, SOON);
		expect(standInView(r, 'ben', SOON)).toMatchObject({
			offer: { name: 'ana', agreed: 1, needed: 2, players: 2, seated: true },
			asked: { agreed: true }
		});
		expect(mayStandIn(r, 'ana', SOON)).toBe(false);
		expect(mayStandIn(agreeStandIn(r, 'cat', 'ana', true, SOON), 'ana', SOON)).toBe(true);
	});

	it('takes the player who runs it out of their seat, and nobody else', () => {
		const ids = (r: RoomState) => r.members.map((m) => m.memberId);
		expect(ids(givesUpSeat(evening(), 'ana'))).toEqual(['ben', 'cat', 'dan', 'eve']);
		expect(ids(givesUpSeat(evening(), 'dan'))).toEqual(['ana', 'ben', 'cat', 'dan', 'eve']);
	});
});
