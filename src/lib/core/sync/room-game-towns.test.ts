import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PublicGameState } from './public-projection.ts';
import {
	everyTown,
	inEachTown,
	inTown,
	isTownsGame,
	moveBetweenTowns,
	seatByName,
	setTownGames,
	townOf,
	withTown
} from './room-game-towns.ts';
import { hostView, newRoom, playerView, publish, seat, unseat, type RoomState } from './room.ts';

const table = (...seats: string[]) =>
	({
		seats: seats.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false }))
	}) as unknown as PublicGameState;
const people = ['ana', 'bo', 'cy', 'dan'].map((memberId) => ({ memberId, name: memberId }));

/** Ana in the first town, Bo and Cy in the second, and Dan watching. */
function twoTowns(): RoomState {
	let room: RoomState = { ...newRoom('host'), members: people };
	room = setTownGames(room, ['one', 'two']).room;
	room = withTown(room, 0, publish(inTown(room, 0), 'one', table('s1', 's2')));
	room = withTown(room, 1, publish(inTown(room, 1), 'two', table('t1', 't2', 't3')));
	room = withTown(room, 0, seat(inTown(room, 0), 'ana', 's1'));
	room = withTown(room, 1, seat(inTown(room, 1), 'bo', 't1'));
	return withTown(room, 1, seat(inTown(room, 1), 'cy', 't2'));
}
const names = (room: RoomState) => room.members.map((m) => m.memberId);
const seats = (room: RoomState) =>
	Object.fromEntries(room.members.map((m) => [m.memberId, [m.inTown ?? 0, m.seatId]]));
const tables = (room: RoomState) =>
	everyTown(room).map((seen) => seen.public?.seats.map((s) => s.seatId));
const wrote = (memberId: string, at: number) => ({
	id: `${memberId}${at}`,
	memberId,
	text: '',
	at
});

describe('a room with several towns', () => {
	it('leaves a room with one game as it is', () => {
		const room = { ...newRoom('host'), gameId: 'one' };
		expect(inTown(room, 0)).toBe(room);
		expect(everyTown(room)).toEqual([room]);
		expect(setTownGames(room, ['one']).room).toBe(room);
		expect(setTownGames(room, 'no list').room).toBe(room);
		expect(isTownsGame(room, 'another')).toBe(true);
	});

	it('shows each town its own game and players, and whoever has no seat', () => {
		const room = twoTowns();
		const [one, two] = everyTown(room);
		expect([one.gameId, names(one)]).toEqual(['one', ['ana', 'dan']]);
		expect([two.gameId, names(two)]).toEqual(['two', ['bo', 'cy', 'dan']]);
		expect(hostView(two).members.map((m) => m.seatId)).toEqual(['t1', 't2', undefined]);
		expect(isTownsGame(two, 'one')).toBe(false);
	});

	it('tells a player’s device nothing of the other town', () => {
		const room = { ...twoTowns() };
		const told = playerView(inTown(room, townOf(room, 'bo')), 'bo');
		expect(told).toMatchObject({
			gameId: 'two',
			place: { town: 1, of: 2 },
			takenSeats: ['t1', 't2']
		});
		// But for which game's notes are theirs, whichever town they go to.
		expect(told.place?.notes).toBe('one');
		expect(JSON.stringify({ ...told, place: undefined })).not.toMatch(
			/"one"|ana|townGames|otherTowns/
		);
	});

	it('keeps what one town did out of the other', () => {
		const room = twoTowns();
		const after = withTown(room, 1, unseat({ ...inTown(room, 1), vote: {} as never }, 'bo'));
		expect(inTown(after, 1).vote).toEqual({});
		expect(inTown(after, 0)).toMatchObject({ gameId: 'one', public: room.public });
		expect(inTown(after, 0).vote).toBeUndefined();
		// Still in the town they were in, now with no seat.
		expect(seats(after)).toMatchObject({ ana: [0, 's1'], bo: [1, undefined], cy: [1, 't2'] });
	});

	it('keeps what is the room’s for every town', () => {
		const room = twoTowns();
		const muted = withTown(room, 1, { ...inTown(room, 1), spectatorsMuted: true });
		expect(everyTown(muted).map((seen) => seen.spectatorsMuted)).toEqual([true, true]);
		expect(inEachTown(room, (seen) => seen)).toBe(room);
	});

	it('seats who has no seat by their name, in a town nobody has open', () => {
		const room = twoTowns();
		const named = (town: number, name: string) => {
			const seen = inTown(room, town);
			const at = seen.public!.seats.map((s, i) => (i === 1 ? { ...s, playerName: name } : s));
			return withTown(room, town, { ...seen, public: { ...seen.public!, seats: at } });
		};
		// Cy has t2 already, so only the first town's second seat is free for Dan.
		expect(seats(seatByName(named(0, ' DAN'), new Set([1])))).toMatchObject({ dan: [0, 's2'] });
		for (const [town, name, open] of [
			[0, 'Dan', 0],
			[0, 'Ana', 1],
			[1, 'Dan', 0]
		] as const) {
			const before = named(town, name);
			expect(seatByName(before, new Set([open]))).toBe(before);
		}
		const two = named(1, 'Dan');
		const free = { ...two, members: two.members.filter((m) => m.memberId !== 'cy') };
		expect(seats(seatByName(free, new Set([0])))).toMatchObject({ dan: [1, 't2'] });
	});

	it('moves players to their place in the other town, with their seat and what they wrote', () => {
		const before = twoTowns();
		const said = withTown(before, 0, { ...inTown(before, 0), messages: [wrote('ana', 5)] });
		const room = withTown(said, 1, {
			...inTown(said, 1),
			messages: [wrote('cy', 1), wrote('bo', 9)]
		});
		const moved = moveBetweenTowns(room, [
			{ from: 1, seatId: 't1' as SeatId, to: 0, at: 1 },
			{ from: 0, seatId: 's1' as SeatId, to: 1, at: 1 },
			// Nobody has this one on a device.
			{ from: 0, seatId: 's2' as SeatId, to: 1, at: 0 }
		]);
		expect(tables(moved)).toEqual([['t1'], ['s2', 's1', 't2', 't3']]);
		expect(inTown(moved, 1).public?.seats.map((s) => s.seatNumber)).toEqual([1, 2, 3, 4]);
		expect(seats(moved)).toEqual({
			ana: [1, 's1'],
			bo: [0, 't1'],
			cy: [1, 't2'],
			dan: [0, undefined]
		});
		expect(moved.members[0].game).toBe('two');
		expect(everyTown(moved).map((seen) => seen.messages?.map((m) => m.memberId))).toEqual([
			['bo'],
			['cy', 'ana']
		]);
	});

	it('moves no seat that isn’t there, nor to a town that isn’t', () => {
		const room = twoTowns();
		const move = { from: 0, seatId: 's1' as SeatId, to: 1, at: 0 };
		for (const bad of [
			{ ...move, seatId: 's9' as SeatId },
			{ ...move, to: 2 },
			{ ...move, to: 0 },
			{ ...move, at: undefined as never },
			null
		])
			expect(moveBetweenTowns(room, [bad])).toBe(room);
	});

	it('goes on with the towns whose game is the same, and clears the others', () => {
		const room = twoTowns();
		expect(setTownGames(room, ['one', 'two']).room).toBe(room);
		const more = setTownGames(room, ['one', 'two', 'three']);
		expect(more.started).toEqual([2]);
		expect(seats(more.room)).toEqual(seats(room));
		const other = setTownGames(room, ['one', 'new']);
		expect(other.started).toEqual([1]);
		expect(seats(other.room)).toMatchObject({ ana: [0, 's1'], bo: [0, undefined] });
		expect(inTown(other.room, 1).gameId).toBeUndefined();
		const single = setTownGames(room, []);
		expect(single.started).toEqual([1]);
		expect(single.room).not.toHaveProperty('otherTowns');
		expect(single.room.gameId).toBe('one');
	});

	it('refuses a list that makes no sense', () => {
		const room = twoTowns();
		for (const games of [['a', 'a'], ['a', 2], ['a', ''], [...'abcdefg']])
			expect(setTownGames(room, games).room).toBe(room);
	});
});
