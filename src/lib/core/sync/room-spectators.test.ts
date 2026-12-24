import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PublicGameState } from './public-projection.ts';
import { hostView, join, newRoom, publish, seat, setName, type RoomState } from './room.ts';
import { onlyWatching, refusesSpectator, setSpectators } from './room-spectators.ts';

// Trevor, 2026-12-23: "Rooms should notify if they allow non-playing spectators or not".

const a = 'a' as SeatId;
const b = 'b' as SeatId;

function table(begun: boolean): PublicGameState {
	return {
		seats: [
			{ seatId: a, seatNumber: 1, dead: false },
			{ seatId: b, seatNumber: 2, dead: false }
		],
		today: { nominations: [], executions: [] },
		corner: { rules: [], ...(begun ? { phase: { kind: 'night', number: 1 } as const } : {}) }
	};
}

/** A two-seat table with Alex in seat a, keeping out spectators. */
function room(begun = false): RoomState {
	let r = publish(newRoom('hash'), 'g1', table(begun));
	r = setName(join(r, 'alex')!, 'alex', { name: 'Alex' });
	return setSpectators(seat(r, 'alex', a), false);
}

describe('spectators', () => {
	it('are welcome until the Storyteller turns them off, and the Storyteller sees it', () => {
		const open = publish(newRoom('hash'), 'g1', table(false));
		expect(open.noSpectators).toBeUndefined();
		expect(hostView(open).noSpectators).toBeUndefined();
		const off = setSpectators(open, false);
		expect(hostView(off).noSpectators).toBe(true);
		expect(setSpectators(off, false)).toBe(off);
		expect(setSpectators(off, true).noSpectators).toBeUndefined();
		expect(setSpectators(off, 'yes')).toBe(off);
	});

	it('kept out, someone new still joins while a seat is open before the game begins', () => {
		expect(onlyWatching(room())).toBe(false);
		expect(refusesSpectator(room(), 'sam')).toBe(false);
	});

	it('kept out, someone new is turned away once every seat is taken', () => {
		let r = setName(join(room(), 'sam')!, 'sam', { name: 'Sam' });
		r = seat(r, 'sam', b);
		expect(onlyWatching(r)).toBe(true);
		expect(refusesSpectator(r, 'kim')).toBe(true);
		// Members already in the room keep coming back.
		expect(refusesSpectator(r, 'sam')).toBe(false);
	});

	it('kept out, someone new is turned away once the game has begun', () => {
		expect(refusesSpectator(room(true), 'sam')).toBe(true);
		expect(refusesSpectator(setSpectators(room(true), true), 'sam')).toBe(false);
	});
});
