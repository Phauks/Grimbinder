import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PlayersPhase } from '#lib/core/rules/game-phase.ts';
import { gameOver, newRoom, publish, type RoomState } from './room.ts';
import { moveSlowEnd } from './slow-room.ts';
import { passStageMoment, followStage, nextStageMoment } from './slow-stage.ts';

const HOUR = 3_600_000;
const seats = [{ seatId: 's1' as SeatId, seatNumber: 1, dead: false }];

const at = (room: RoomState, now: PlayersPhase | undefined, time: number, slow = true) =>
	followStage(
		publish(room, 'g1', {
			seats,
			...(now ? { now } : {}),
			...(slow ? { slow: { days: 2, nights: 1 } } : {})
		}),
		time
	);
const night = { kind: 'night', number: 1 } as const;
const day = { kind: 'day', number: 1 } as const;

describe('a slow game’s days and nights', () => {
	it('last as long as the Storyteller chose, each from when it began', () => {
		let room = at(newRoom('hash'), { kind: 'setup' }, 0);
		expect(room.stage).toBeUndefined();
		room = at(room, night, 1000);
		expect(room.stage).toMatchObject({ kind: 'night', endsAt: 1000 + 24 * HOUR });
		room = at(room, day, 5000);
		expect(room.stage).toMatchObject({ kind: 'day', endsAt: 5000 + 48 * HOUR });
		// Players’ devices show the room’s time, whatever timer the Storyteller’s device sends.
		expect(room.public?.timer).toMatchObject({
			startedAt: 5000,
			durationMs: 48 * HOUR,
			slow: true
		});
	});

	it('go on as the table changes, and through Town', () => {
		const room = at(newRoom('hash'), day, 0);
		expect(at(room, { kind: 'town', number: 1 }, HOUR).stage).toEqual(room.stage);
	});

	it('go on while the Storyteller’s device is away from its board', () => {
		const room = at(newRoom('hash'), day, 0);
		const away = at(room, undefined, HOUR);
		expect(away.stage).toEqual(room.stage);
		expect(away.public?.now).toEqual(day);
		// Another game in the same room starts its own clock.
		const other = publish(room, 'g2', { seats, now: day, slow: { days: 1, nights: 1 } });
		expect(followStage(other, HOUR).stage).toMatchObject({ startedAt: HOUR, endsAt: 25 * HOUR });
	});

	it('end once, on time, and not before', () => {
		const room = at(newRoom('hash'), day, 0);
		// Nominations close as the last quarter begins.
		expect(nextStageMoment(room)).toBe(36 * HOUR);
		expect(passStageMoment(room, 36 * HOUR - 1)).toBe(room);
		const late = passStageMoment(room, 36 * HOUR);
		expect(late.stage).toMatchObject({ late: true });
		// Then its last three hours, for whoever hasn't voted, and its end.
		expect(nextStageMoment(late)).toBe(45 * HOUR);
		const soon = passStageMoment(late, 45 * HOUR);
		expect(nextStageMoment(soon)).toBe(48 * HOUR);
		expect(passStageMoment(soon, 48 * HOUR - 1)).toBe(soon);
		const ended = passStageMoment(soon, 48 * HOUR);
		expect(ended.stage?.over).toBe(true);
		expect(nextStageMoment(ended)).toBeUndefined();
		expect(at(ended, day, 49 * HOUR).stage?.over).toBe(true);
	});

	it('get more or less time from the Storyteller, up to a week', () => {
		const room = at(newRoom('hash'), day, 0);
		expect(moveSlowEnd(room, 5 * HOUR, HOUR).stage?.endsAt).toBe(5 * HOUR);
		const now = moveSlowEnd(room, 0, HOUR);
		expect(now.stage).toMatchObject({ endsAt: HOUR, over: true });
		const more = moveSlowEnd(now, 60 * HOUR, 2 * HOUR);
		expect(more.stage?.over).toBeUndefined();
		expect(nextStageMoment(more)).toBe(45 * HOUR);
		expect(moveSlowEnd(room, 999 * HOUR, HOUR).stage?.endsAt).toBe(7 * 24 * HOUR);
		expect(moveSlowEnd(room, 'soon', HOUR)).toBe(room);
	});

	it('are none in a game at the usual pace, or once it is over', () => {
		expect(at(newRoom('hash'), day, 0, false).stage).toBeUndefined();
		expect(at(newRoom('hash'), day, 0, false).public?.timer).toBeUndefined();
		const over = gameOver(at(newRoom('hash'), day, 0), 'g1');
		expect(followStage(over, HOUR).stage).toBeUndefined();
	});
});
