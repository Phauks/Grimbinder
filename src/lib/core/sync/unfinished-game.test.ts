import { TWO_CABINS } from '#lib/core/testing/games/game-files.test-support.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import { describe, expect, it } from 'vitest';
import type { PublicGameState } from './public-projection.ts';
import { openParty, startParty } from './room-party.ts';
import { join, newRoom, setName, type RoomState } from './room.ts';
import { leaveRoom } from './room-removed.ts';
import { atRest, isUnfinished } from './unfinished-game.ts';

// Trevor, 2027-01-01: "Make sure that players can save mid-game and return later?"

const people = (room: RoomState, count: number) =>
	Array.from({ length: count }, (_, i) => `m${i}`).reduce(
		(r, id) => setName(join(r, id)!, id, { name: id }),
		room
	);

function town(now: PublicGameState['now'], seated = true): RoomState {
	const room = people(newRoom('hash'), 1);
	return {
		...room,
		gameId: 'g1',
		public: { seats: [], ...(now && { now }) },
		members: room.members.map((m) => (seated ? { ...m, seatId: 's1' as SeatId } : m))
	};
}

const night = { kind: 'night', number: 1 } as PublicGameState['now'];

describe('a game to come back to', () => {
	it('is an open table with a piece out, and not an empty one', () => {
		const room: RoomState = {
			...newRoom('hash'),
			lobby: { place: 'online', open: true, table: 't' }
		};
		expect(isUnfinished(room, true)).toBe(true);
		expect(isUnfinished(room, false)).toBe(false);
	});

	it('is a Storyteller’s game that began, has someone seated and hasn’t ended', () => {
		expect(isUnfinished(town(night), false)).toBe(true);
		expect(isUnfinished(town(night, false), false)).toBe(false);
		expect(isUnfinished(town({ kind: 'setup' } as PublicGameState['now']), false)).toBe(false);
		expect(isUnfinished(town(undefined), false)).toBe(false);
		expect(isUnfinished({ ...town(night), ended: { gameId: 'g1' } }, false)).toBe(false);
		// The one before it ended, and this one goes on.
		expect(isUnfinished({ ...town(night), ended: { gameId: 'g0' } }, false)).toBe(true);
	});

	it('is any of several towns’ games, and every town rests', () => {
		const { gameId: _one, public: table, members, ...room } = town(night);
		void _one;
		const second = { gameId: 'g2', public: table };
		const two: RoomState = {
			...room,
			gameId: 'g1',
			ended: { gameId: 'g1' },
			members: members.map((m) => ({ ...m, inTown: 1 })),
			townGames: ['g1', 'g2'],
			otherTowns: [{ ...second, messages: [] }]
		};
		expect(isUnfinished(two, false)).toBe(true);
		const over = [{ ...second, ended: { gameId: 'g2' } }];
		expect(isUnfinished({ ...two, otherTowns: over }, false)).toBe(false);
		const rested = atRest(two);
		expect(rested.otherTowns).toEqual([{ gameId: 'g2', public: { ...table } }]);
		expect(rested).toMatchObject({ townGames: ['g1', 'g2'], members: [{ inTown: 1 }] });
	});

	it('is a game with no Storyteller from its start until it is over', () => {
		const lobby = people(openParty(newRoom('hash'), TWO_CABINS), 6);
		expect(isUnfinished(lobby, false)).toBe(false);
		const setup = { rounds: 3, extras: [], seconds: [180, 120, 60] };
		const members = lobby.members.map((m) => m.memberId);
		const on = startParty(lobby, { setup, members }, 'g1', () => 0.5, 0);
		expect(isUnfinished(on, false)).toBe(true);
		const { game } = on.party!;
		const done = { ...game!, state: { ...(game!.state as object), phase: 'done' } };
		expect(isUnfinished({ ...on, party: { ...on.party!, game: done } }, false)).toBe(false);
	});
});

describe('a room at rest', () => {
	it('names nobody who left a game with no Storyteller, and everyone who stayed', () => {
		const lobby = people(openParty(newRoom('hash'), TWO_CABINS), 6);
		const setup = { rounds: 3, extras: [], seconds: [180, 120, 60] };
		const members = lobby.members.map((m) => m.memberId);
		const on = startParty(lobby, { setup, members }, 'g1', () => 0.5, 0);
		expect(atRest(on).party).toEqual(on.party);
		const { party } = atRest(leaveRoom(on, 'm2'));
		expect((party!.game!.state as { names: string[] }).names).toEqual([
			'm0',
			'm1',
			'3',
			'm3',
			'm4',
			'm5'
		]);
		// The seat is still theirs to come back to.
		expect(party!.game!.members).toEqual(members);
	});

	it('keeps its waiting room on when it was, without anyone in it', () => {
		const room: RoomState = {
			...newRoom('hash'),
			waiting: { listed: true, people: [{ memberId: 'x', name: 'Kit' }], host: 'm0' }
		};
		expect(atRest(room).waiting).toEqual({ on: true, host: 'm0' });
	});

	it('keeps what a player was given at night, and no grimoire opened for one', () => {
		const given = (kind: string) => ({ id: kind, seatId: 's1', info: {}, kind });
		const room = {
			...town(night),
			nightInfo: [given('cards'), given('grimoire')]
		} as unknown as RoomState;
		expect(atRest(room).nightInfo?.map(({ kind }) => kind)).toEqual(['cards']);
	});

	it('shows nobody’s look on the table', () => {
		const room = town(night);
		const seat = { seatId: 's1', seatNumber: 1, dead: false };
		const shown = {
			...room,
			public: {
				...room.public,
				storytellerName: 'Sam',
				storyteller: { pronouns: 'they/them', picture: 'x' },
				seats: [{ ...seat, avatar: 'a', frame: 'f' }]
			}
		} as unknown as RoomState;
		expect(atRest(shown).public).toEqual({ now: night, storytellerName: 'Sam', seats: [seat] });
	});
});
