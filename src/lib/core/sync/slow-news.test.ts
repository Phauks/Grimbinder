import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { NominationOffer } from './room-nomination-vote.ts';
import { nightInfoMessage } from './room-night-info.ts';
import type { ClientMessage } from './room-protocol.ts';
import { agreeStandIn, offerStandIn, STORYTELLER_AWAY_MS } from './room-stand-in.ts';
import { STORYTELLER } from './room-voice.ts';
import { newRoom, publishTable, type RoomState } from './room.ts';
import { isSlowNewsPath, slowNews, slowNewsPath } from './slow-news.ts';
import { followSlowGame, moveSlowEnd, passSlowMoment, slowMessage } from './slow-room.ts';

const HOUR = 3_600_000;
const [ANA, BEN, CAT] = ['ana', 'ben', 'cat'] as SeatId[];
const ALL = [ANA, BEN, CAT];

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

function publish(room: RoomState, kind: 'day' | 'night', number: number, at = 0, gameId = 'g1') {
	const seats = ALL.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false }));
	const slow = { days: 1, nights: 1, standIn: true } as const;
	const state = { seats, now: { kind, number }, slow };
	const message = { type: 'publish', gameId, state, nominating: OFFER } as const;
	return followSlowGame(publishTable(room, message, new Set(ALL)), at);
}

/** Night 1, with a member in each seat, named as it is, and Dan watching. */
function night(): RoomState {
	const members = ALL.map((seatId) => ({ memberId: seatId as string, seatId, name: seatId }));
	return {
		...publish(newRoom('hash'), 'night', 1),
		members: [...members, { memberId: 'dan', name: 'dan' }]
	};
}
const day = (room = night()) => publish(room, 'day', 1);
const says = (room: RoomState, by: string, message: ClientMessage) =>
	slowMessage(room, by, message)!;
const nominate = (room: RoomState, by: SeatId, nominee: SeatId) =>
	says(room, by, { type: 'nominate', voteId: `on-${nominee}`, nominee });

describe('news of a slow game', () => {
	it('tells every player of a new day, once', () => {
		const next = day();
		expect(slowNews(night(), next, 0)).toEqual(ALL.map((to) => ({ to, news: 'day' })));
		expect(slowNews(next, publish(next, 'day', 1), 0)).toEqual([]);
		expect(slowNews(next, publish(next, 'night', 2), 0)).toEqual([]);
		// Another game on the table is no news of this one.
		expect(slowNews(night(), publish(night(), 'day', 1, 0, 'g2'), 0)).toEqual([]);
	});

	it('tells the player who was nominated, and nobody of their own nomination', () => {
		const room = nominate(day(), ANA, BEN);
		expect(slowNews(day(), room, 0)).toEqual([{ to: BEN, news: 'nominated' }]);
		expect(slowNews(room, nominate(room, CAT, CAT), 0)).toEqual([]);
	});

	it('tells who hasn’t voted when the day ends soon', () => {
		let room = nominate(day(), ANA, BEN);
		room = says(room, ANA, { type: 'raise-hand', voteId: 'on-ben', up: true });
		room = says(room, CAT, {
			type: 'plan',
			id: 'p',
			plan: { does: 'vote', voteId: 'on-ben', when: 0 }
		});
		const late = passSlowMoment(room, 18 * HOUR);
		expect(late.stage).toMatchObject({ late: true });
		expect(slowNews(room, late, 0)).toEqual([]);
		const soon = passSlowMoment(late, 21 * HOUR);
		// Ana voted, and Cat planned to.
		expect(slowNews(late, soon, 0)).toEqual([{ to: BEN, news: 'last-hours' }]);
		expect(slowNews(day(), passSlowMoment(day(), 21 * HOUR), 0)).toEqual([]);
	});

	it('tells the Storyteller when the time is up', () => {
		expect(slowNews(day(), moveSlowEnd(day(), 0, HOUR), HOUR)).toEqual([
			{ to: STORYTELLER, news: 'day-over' }
		]);
		expect(slowNews(night(), passSlowMoment(night(), 24 * HOUR), 0)).toEqual([
			{ to: STORYTELLER, news: 'night-over' }
		]);
	});

	it('tells a player something is for them, and the Storyteller when every answer is in', () => {
		const ask = (room: RoomState, id: string, seatId: SeatId) =>
			nightInfoMessage(room, STORYTELLER, {
				type: 'night-info',
				id,
				seatId,
				info: { kind: 'ask', count: 1 }
			})!;
		const one = ask(night(), 'i1', ANA);
		expect(slowNews(night(), one, 0)).toEqual([{ to: ANA, news: 'given' }]);
		const two = ask(one, 'i2', BEN);
		const answer = (room: RoomState, by: SeatId, id: string) =>
			nightInfoMessage(room, by, { type: 'night-answer', id, seats: [CAT] })!;
		const first = answer(two, ANA, 'i1');
		expect(slowNews(two, first, 0)).toEqual([]);
		expect(slowNews(first, answer(first, BEN, 'i2'), 0)).toEqual([
			{ to: STORYTELLER, news: 'answers-in' }
		]);
	});

	it('tells of an offer to run the game, and who offered once players agree', () => {
		const now = STORYTELLER_AWAY_MS;
		const away = { ...night(), storytellerLeftAt: 0, standInCopy: 'g1' };
		const offered = offerStandIn(away, 'dan', true, now);
		expect(slowNews(away, offered, now)).toEqual([{ to: STORYTELLER, news: 'stand-in' }]);
		const one = agreeStandIn(offered, ANA, 'dan', true, now);
		expect(slowNews(offered, one, now)).toEqual([]);
		const two = agreeStandIn(one, BEN, 'dan', true, now);
		expect(slowNews(one, two, now)).toEqual([{ to: 'dan', news: 'run-it' }]);
	});

	it('tells whoever is written to by the Storyteller, and the Storyteller of a player', () => {
		const at = { at: 0 };
		const before = { ...day(), messages: [{ ...at, id: 'm1', memberId: ANA, text: 'Old' }] };
		const next = {
			...before,
			messages: [
				{ ...before.messages[0], text: 'Changed' },
				{ ...at, id: 'm2', memberId: BEN, text: 'Hello' },
				{ ...at, id: 'm3', memberId: ANA, text: 'Yes', fromStoryteller: true as const }
			]
		};
		expect(slowNews(before, next, 0)).toEqual([
			{ to: STORYTELLER, news: 'wrote', from: BEN },
			{ to: ANA, news: 'wrote', from: STORYTELLER }
		]);
	});

	it('opens the game it is about', () => {
		const news = { type: 'slow-game', news: 'day' } as const;
		expect(slowNewsPath({ ...news, code: '123456' })).toBe('/join/123456');
		expect(slowNewsPath({ ...news, gameId: 'a-b' })).toBe('/game/a-b');
		expect(slowNewsPath({ ...news, code: '//evil.example' })).toBe('/play');
		expect(isSlowNewsPath('/join/123456')).toBe(true);
		expect(isSlowNewsPath('/game/../admin')).toBe(false);
		expect(isSlowNewsPath('https://evil.example')).toBe(false);
	});
});
