import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PublicGameState } from './public-projection.ts';
import {
	hostView,
	join,
	newRoom,
	playerView,
	publish,
	roleSeen,
	seat,
	setName,
	setRoles,
	type RoomState
} from './room.ts';

const s = (id: string) => id as SeatId;

function table(...ids: string[]): PublicGameState {
	return {
		seats: ids.map((id, i) => ({ seatId: s(id), seatNumber: i + 1, dead: false }))
	};
}

/** Alex in seat a, Sam in seat b, of game g1. */
function room(): RoomState {
	let r = publish(newRoom('hash'), 'g1', table('a', 'b', 'c'));
	for (const [id, name, seatId] of [
		['alex', 'Alex', 'a'],
		['sam', 'Sam', 'b']
	]) {
		r = seat(setName(join(r, id)!, id, { name }), id, seatId);
	}
	return r;
}

const roles = { a: { characterId: 'cardcounter' }, b: { characterId: 'outlaw' } };

describe('players’ own characters in the room', () => {
	it('gives each phone its own seat’s character only, while players may see them', () => {
		const shown = setRoles(room(), { gameId: 'g1', show: true, roles });
		expect(playerView(shown, 'alex').role).toEqual({ characterId: 'cardcounter' });
		expect(playerView(shown, 'sam').role).toEqual({ characterId: 'outlaw' });
		const hidden = setRoles(shown, { gameId: 'g1', show: false, roles });
		expect(playerView(hidden, 'alex').role).toBeUndefined();
		// Hidden, the room keeps none of them.
		expect(hidden.roles?.seats).toEqual({});
	});

	it('tells each phone when it stops seeing its character, for its countdown', () => {
		const shown = setRoles(room(), { gameId: 'g1', show: true, roles, until: 60_000 });
		expect(playerView(shown, 'alex').roleUntil).toBe(60_000);
		// Kim has no seat, so no character and no countdown.
		expect(playerView(join(shown, 'kim')!, 'kim').roleUntil).toBeUndefined();
		// A seat opened on its own has no end, and a malformed time is dropped.
		const open = setRoles(room(), { gameId: 'g1', show: false, roles, open: ['a'], until: 60_000 });
		expect(playerView(open, 'alex').role).toEqual({ characterId: 'cardcounter' });
		expect(playerView(open, 'alex').roleUntil).toBeUndefined();
		const odd = setRoles(room(), { gameId: 'g1', show: true, roles, until: 'soon' });
		expect(playerView(odd, 'alex').roleUntil).toBeUndefined();
	});

	it('gives a spectator, or a phone in another seat, nothing', () => {
		let r = setRoles(room(), { gameId: 'g1', show: true, roles });
		r = join(r, 'kim')!;
		expect(playerView(r, 'kim').role).toBeUndefined();
		r = seat(setName(r, 'kim', { name: 'Kim' }), 'kim', 'c');
		expect(playerView(r, 'kim').role).toBeUndefined();
	});

	it('tells the Storyteller who has looked, until their character changes', () => {
		let r = setRoles(room(), { gameId: 'g1', show: true, roles });
		expect(hostView(r).rolesSeen).toEqual([]);
		r = roleSeen(r, 'alex');
		expect(hostView(r).rolesSeen).toEqual(['a']);
		// Hiding keeps who has looked.
		expect(hostView(setRoles(r, { gameId: 'g1', show: false })).rolesSeen).toEqual(['a']);
		r = setRoles(r, {
			gameId: 'g1',
			show: true,
			roles: { ...roles, a: { characterId: 'cardcounter', alignment: 'evil' } }
		});
		expect(hostView(r).rolesSeen).toEqual([]);
	});

	it('ignores looking with nothing to see, and roles for another game or unknown seats', () => {
		const r = room();
		expect(roleSeen(r, 'alex')).toBe(r);
		expect(setRoles(r, { gameId: 'g2', show: true, roles })).toBe(r);
		expect(setRoles(r, { gameId: 'g1', show: 'yes', roles })).toBe(r);
		const odd = setRoles(r, {
			gameId: 'g1',
			show: true,
			roles: { a: { characterId: 'cardcounter' }, z: { characterId: 'outlaw' } }
		});
		expect(odd.roles?.seats).toEqual({ a: { characterId: 'cardcounter' } });
	});

	it('forgets every character when a new game starts', () => {
		const r = publish(
			roleSeen(setRoles(room(), { gameId: 'g1', show: true, roles }), 'alex'),
			'g2',
			table('a', 'b')
		);
		expect(playerView(r, 'alex').role).toBeUndefined();
		expect(hostView(r).rolesSeen).toEqual([]);
		// The new game's roles start with nobody having looked.
		expect(hostView(setRoles(r, { gameId: 'g2', show: true, roles })).rolesSeen).toEqual([]);
	});

	// Give a seat (Trevor, 2026-11-06): the new player sees theirs, and nobody else's opens.
	it('lets only the open seats see theirs while the rest are hidden', () => {
		const r = setRoles(room(), { gameId: 'g1', show: false, roles, open: ['a', 'nowhere'] });
		expect(playerView(r, 'alex').role).toEqual({ characterId: 'cardcounter' });
		expect(playerView(r, 'sam').role).toBeUndefined();
		expect(r.roles?.seats).toEqual({ a: { characterId: 'cardcounter' } });
		expect(r.roles?.open).toEqual(['a']);
	});

	it('forgets who looked when a different phone takes the seat', () => {
		let r = setRoles(room(), { gameId: 'g1', show: true, roles });
		r = roleSeen(r, 'alex');
		expect(hostView(r).rolesSeen).toEqual(['a']);
		r = seat(r, 'alex', 'a');
		expect(hostView(r).rolesSeen).toEqual(['a']);
		r = seat(setName(join(r, 'kim')!, 'kim', { name: 'Kim' }), 'kim', 'a');
		expect(hostView(r).rolesSeen).toEqual([]);
		expect(playerView(r, 'kim').role).toEqual({ characterId: 'cardcounter' });
	});
});
