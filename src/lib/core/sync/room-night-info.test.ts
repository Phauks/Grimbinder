import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PublicGameState } from './public-projection.ts';
import type { NightInfoGiven } from './room-night-info.ts';
import type { ClientMessage } from './room-protocol.ts';
import {
	gameOver,
	hostView,
	join,
	newRoom,
	nightInfoMessage,
	openNightGrimoires,
	playerView,
	publish,
	publishTable,
	seat,
	setName,
	townView,
	unseat,
	type RoomState
} from './room.ts';
import { STORYTELLER } from './room-voice.ts';

const SEATS = ['s1', 's2', 's3', 's4'] as SeatId[];
const night = (number: number) => ({ kind: 'night' as const, number });

function table(now: PublicGameState['now'] = night(1)): PublicGameState {
	return {
		seats: SEATS.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false })),
		now
	};
}

/** Ana, Bo and Cy sit in the first three seats; a spectator watches. */
function room(): RoomState {
	let r = publish(newRoom('hash'), 'g1', table());
	['ana', 'bo', 'cy'].forEach((id, i) => {
		r = seat(setName(join(r, id)!, id, { name: id }), id, SEATS[i]);
	});
	return join(r, 'watcher')!;
}

const send = (r: RoomState, by: string, message: ClientMessage) =>
	nightInfoMessage(r, by, message) ?? r;
const give = (r: RoomState, info: NightInfoGiven, seatId = SEATS[0], id = 'i1') =>
	send(r, STORYTELLER, { type: 'night-info', id, seatId, info });
const ASK: NightInfoGiven = { kind: 'ask', count: 2, from: 'cardreader' };
const CARD: NightInfoGiven = { kind: 'cards', cards: [{ title: 'Your number is', detail: '2' }] };
const shown = (r: RoomState, by: string) => playerView(r, by).nightInfo;
const status = (r: RoomState) => hostView(r).nightInfo;

describe('what the Storyteller gives one player', () => {
	it('reaches that player alone', () => {
		const r = give(room(), CARD);
		expect(shown(r, 'ana')).toEqual({ id: 'i1', ...CARD });
		for (const other of ['bo', 'cy', 'watcher']) {
			expect(JSON.stringify(playerView(r, other))).not.toContain('Your number is');
			expect(shown(r, other)).toBeUndefined();
		}
		expect(JSON.stringify(townView(r))).not.toContain('Your number is');
		expect(status(r)).toEqual([{ id: 'i1', seatId: SEATS[0], kind: 'cards' }]);
	});

	it('is only the Storyteller’s to give or take back', () => {
		const bo = send(room(), 'bo', {
			type: 'night-info',
			id: 'i1',
			seatId: SEATS[0],
			info: CARD
		});
		expect(shown(bo, 'ana')).toBeUndefined();
		const r = give(room(), CARD);
		expect(shown(send(r, 'bo', { type: 'take-night-info', id: 'i1' }), 'ana')).toBeDefined();
		const taken = send(r, STORYTELLER, { type: 'take-night-info', id: 'i1' });
		expect(shown(taken, 'ana')).toBeUndefined();
		expect(taken.nightInfo).toBeUndefined();
	});

	it('asks for players, and brings the answer back once', () => {
		const r = give(room(), ASK);
		const answer = (by: string, seats: unknown) =>
			send(r, by, { type: 'night-answer', id: 'i1', seats: seats as SeatId[] });
		// Too few, the same player twice, someone not at the table, or another player answering.
		for (const wrong of [[SEATS[1]], [SEATS[1], SEATS[1]], [SEATS[1], 'nobody'], 'x'])
			expect(answer('ana', wrong)).toBe(r);
		expect(answer('bo', [SEATS[1], SEATS[2]])).toBe(r);
		const done = answer('ana', [SEATS[2], SEATS[1]]);
		expect(status(done)).toEqual([
			{ id: 'i1', seatId: SEATS[0], kind: 'ask', seen: true, answer: [SEATS[2], SEATS[1]] }
		]);
		expect(shown(done, 'ana')).toBeUndefined();
		const again = send(done, 'ana', {
			type: 'night-answer',
			id: 'i1',
			seats: [SEATS[0], SEATS[1]]
		});
		expect(again).toBe(done);
	});

	it('takes no one as an answer only where the player may choose no one', () => {
		const none: ClientMessage = { type: 'night-answer', id: 'i1', seats: [] };
		const answer = (r: RoomState) => status(r)?.[0]?.answer;
		expect(answer(send(give(room(), ASK), 'ana', none))).toBeUndefined();
		const may = give(room(), { ...ASK, orNoOne: true });
		expect(shown(may, 'ana')).toMatchObject({ kind: 'ask', orNoOne: true });
		const unknown = send(may, 'ana', { ...none, seats: ['gone' as SeatId] });
		expect(answer(unknown)).toBeUndefined();
		const r = send(may, 'ana', none);
		expect(answer(r)).toEqual([]);
		expect(shown(r, 'ana')).toBeUndefined();
	});

	it('keeps a question up until it is answered, and forgets a card once closed', () => {
		const ask = give(room(), ASK);
		expect(send(ask, 'ana', { type: 'night-close', id: 'i1' })).toBe(ask);
		const seen = send(give(room(), CARD), 'ana', { type: 'night-seen', id: 'i1' });
		expect(status(seen)).toMatchObject([{ seen: true }]);
		expect(send(seen, 'bo', { type: 'night-close', id: 'i1' })).toBe(seen);
		const closed = send(seen, 'ana', { type: 'night-close', id: 'i1' });
		expect(shown(closed, 'ana')).toBeUndefined();
		expect(status(closed)).toMatchObject([{ seen: true, closed: true }]);
		expect(JSON.stringify(closed)).not.toContain('Your number is');
	});

	it('replaces what that player had, and leaves the others theirs', () => {
		let r = give(give(room(), CARD), CARD, SEATS[1], 'i2');
		r = give(r, ASK, SEATS[0], 'i3');
		expect(shown(r, 'ana')?.id).toBe('i3');
		expect(shown(r, 'bo')?.id).toBe('i2');
		expect(status(r)).toHaveLength(2);
	});

	it('never reaches another phone that takes the seat', () => {
		let r = give(room(), CARD);
		r = seat(unseat(r, 'ana'), 'watcher', SEATS[0]);
		expect(shown(r, 'watcher')).toBeUndefined();
		expect(shown(r, 'ana')).toBeUndefined();
		expect(status(r)).toBeUndefined();
	});

	it('is gone at dawn, in another game and once the game is over', () => {
		const r = give(room(), CARD);
		const publishAt = (gameId: string, now: PublicGameState['now']) =>
			publishTable(r, { type: 'publish', gameId, state: table(now) }, new Set());
		expect(shown(publishAt('g1', night(1)), 'ana')).toBeDefined();
		expect(publishAt('g1', { kind: 'day', number: 1 }).nightInfo).toBeUndefined();
		expect(publishAt('g2', night(1)).nightInfo).toBeUndefined();
		expect(shown(gameOver(r, 'g1', 'good'), 'ana')).toBeUndefined();
	});

	it('takes no seat without a phone, and nothing malformed', () => {
		const r = room();
		expect(give(r, CARD, SEATS[3])).toBe(r);
		for (const bad of [
			null,
			{ kind: 'ask', count: 0 },
			{ kind: 'ask', count: 99 },
			{ kind: 'ask', count: 1.5 },
			{ kind: 'cards', cards: [] },
			{ kind: 'cards', cards: [{ title: ' ' }, 3] },
			{ kind: 'code' }
		])
			expect(give(r, bad as NightInfoGiven)).toBe(r);
	});

	it('keeps only the parts a card has', () => {
		const card = {
			title: 'This is the Demon',
			html: '<b>x</b>',
			font: 'nope',
			characters: [{ id: 'outlaw', alignment: 'evil', secret: 1 }, { id: 4 }],
			seats: [SEATS[2], 'nobody']
		};
		const r = give(room(), { kind: 'cards', cards: [card] } as unknown as NightInfoGiven);
		expect(shown(r, 'ana')).toEqual({
			id: 'i1',
			kind: 'cards',
			cards: [
				{
					title: 'This is the Demon',
					characters: [{ id: 'outlaw', alignment: 'evil' }],
					seats: [SEATS[2]]
				}
			]
		});
	});

	it('names whose device a Grimoire goes to until it is closed', () => {
		const r = give(room(), { kind: 'grimoire', from: 'peepingtom' }, SEATS[1]);
		expect(shown(r, 'bo')).toEqual({ id: 'i1', kind: 'grimoire', from: 'peepingtom' });
		expect(openNightGrimoires(r)).toEqual([{ id: 'i1', memberId: 'bo' }]);
		expect(openNightGrimoires(send(r, 'bo', { type: 'night-close', id: 'i1' }))).toEqual([]);
	});
});

describe('keeping everyone else busy', () => {
	const real: NightInfoGiven = { kind: 'ask', count: 2, title: 'Which 2?', busy: true };
	const questions: NightInfoGiven[] = ['Horse?', 'Owl?'].map((title) => ({
		kind: 'ask',
		count: 2,
		title,
		busy: true
	}));
	const lines: NightInfoGiven[] = [
		{ kind: 'cards', cards: [{ title: 'Nothing', detail: 'Rain.' }], busy: true }
	];
	const busy = (r: RoomState, given = questions, id = 'b1', by: string = STORYTELLER) =>
		send(r, by, { type: 'night-busy', id, given });
	const answer = (r: RoomState, by: string, ...seats: SeatId[]) =>
		send(r, by, { type: 'night-answer', id: shown(r, by)!.id, seats });

	it('gives every other player a card of the same shape, unlike their neighbour’s', () => {
		const r = busy(give(room(), real));
		expect(shown(r, 'ana')).toEqual({ id: 'i1', ...real });
		expect(shown(r, 'bo')).toEqual({ id: 'b1:1', ...questions[1] });
		expect(shown(r, 'cy')).toEqual({ id: 'b1:2', ...questions[0] });
		expect(shown(r, 'watcher')).toBeUndefined();
		// By place at the table, whoever acts: comparing questions afterwards shows no gap.
		const other = busy(give(room(), real, SEATS[1]));
		expect(shown(other, 'ana')).toMatchObject({ title: 'Horse?' });
		expect(shown(other, 'cy')).toMatchObject({ title: 'Horse?' });
	});

	it('never tells a player’s device which cards only keep people busy', () => {
		const r = busy(give(room(), real));
		for (const id of ['ana', 'bo', 'cy', 'watcher'])
			expect(JSON.stringify(playerView(r, id))).not.toContain('filler');
		expect(JSON.stringify(townView(r))).not.toMatch(/Horse|Which 2/);
	});

	it('is only the Storyteller’s to give', () => {
		const r = give(room(), real);
		expect(busy(r, questions, 'b1', 'bo')).toBe(r);
		expect(busy(r, [{ kind: 'grimoire' }])).toBe(r);
	});

	it('tells the Storyteller who is done, never what they chose', () => {
		const r = answer(busy(give(room(), real)), 'bo', SEATS[0], SEATS[2]);
		expect(status(r)).toEqual([
			{ id: 'i1', seatId: SEATS[0], kind: 'ask' },
			{ id: 'b1:1', seatId: SEATS[1], kind: 'ask', filler: true, seen: true, closed: true },
			{ id: 'b1:2', seatId: SEATS[2], kind: 'ask', filler: true }
		]);
	});

	it('shows the last question’s votes once the real answer comes, naming no voter', () => {
		let r = busy(give(room(), real), [questions[0]]);
		r = answer(r, 'ana', SEATS[3], SEATS[2]);
		r = answer(r, 'bo', SEATS[0], SEATS[2]);
		r = answer(r, 'cy', SEATS[0], SEATS[1]);
		r = busy(give(r, { ...CARD, busy: true } as NightInfoGiven, SEATS[0], 'i2'), lines, 'b2');
		expect(shown(r, 'ana')).toMatchObject({ cards: [{ detail: '2' }] });
		for (const by of ['bo', 'cy']) {
			// The real choice is no vote: seat 4 was chosen by Ana alone.
			expect(shown(r, by)).toMatchObject({
				kind: 'cards',
				cards: [
					{
						title: 'Horse?',
						votes: [
							{ seatId: SEATS[0], count: 2 },
							{ seatId: SEATS[2], count: 1 },
							{ seatId: SEATS[1], count: 1 }
						]
					}
				]
			});
		}
		// With no question since, there is nothing to show but a line.
		const next = busy(give(r, CARD, SEATS[0], 'i3'), lines, 'b3');
		expect(shown(next, 'bo')).toMatchObject({ cards: [{ title: 'Nothing', detail: 'Rain.' }] });
	});

	it('leaves a real card alone, and a question of the same shape already open', () => {
		let r = busy(give(room(), real));
		r = busy(give(r, real, SEATS[1], 'i2'), questions, 'b2');
		expect(shown(r, 'ana')?.id).toBe('i1');
		expect(shown(r, 'bo')?.id).toBe('i2');
		expect(shown(r, 'cy')?.id).toBe('b1:2');
	});

	it('ends with the real one taken back, and at dawn', () => {
		const r = busy(give(room(), real));
		expect(status(send(r, STORYTELLER, { type: 'take-night-info', id: 'i1' }))).toBeUndefined();
		const one = send(r, STORYTELLER, { type: 'take-night-info', id: 'b1:1' });
		expect(status(one)).toHaveLength(2);
		expect(status(publish(r, 'g1', table({ kind: 'day', number: 1 })))).toBeUndefined();
	});
});
