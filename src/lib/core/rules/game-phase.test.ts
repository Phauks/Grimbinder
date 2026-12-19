import { describe, expect, it } from 'vitest';
import {
	gamePhase,
	isFirstNight,
	nightNumber,
	parsePlayersPhase,
	parseSetupLook
} from './game-phase.ts';

describe('game phase', () => {
	it('is Setup until the first night begins, then Night 1', () => {
		expect(gamePhase(0, { begun: false, nightUnderway: false })).toEqual({ kind: 'setup' });
		expect(gamePhase(0, { begun: true, nightUnderway: false })).toEqual({
			kind: 'night',
			number: 1
		});
		// A night under way has begun, whatever the device's clock says.
		expect(gamePhase(0, { begun: false, nightUnderway: true })).toEqual({
			kind: 'night',
			number: 1
		});
	});

	it('numbers each day as the night before it: Day 3, then Night 4', () => {
		// Begun or not on this device, a game with days played is past Setup.
		expect(gamePhase(3, { begun: false, nightUnderway: false })).toEqual({
			kind: 'day',
			number: 3
		});
		expect(gamePhase(3, { begun: true, nightUnderway: true })).toEqual({
			kind: 'night',
			number: 4
		});
	});

	it('opens with Day 1 where rounds open with a day, and numbers each night as the day before it', () => {
		// Trevor, 2026-12-18: "although this game uses a day night cycle, not all games may".
		const dayFirst = true;
		expect(gamePhase(0, { begun: true, nightUnderway: false, dayFirst })).toEqual({
			kind: 'setup'
		});
		expect(gamePhase(1, { begun: true, nightUnderway: false, dayFirst })).toEqual({
			kind: 'day',
			number: 1
		});
		expect(gamePhase(1, { begun: true, nightUnderway: true, dayFirst })).toEqual({
			kind: 'night',
			number: 1
		});
		expect(gamePhase(2, { begun: true, nightUnderway: false, dayFirst })).toEqual({
			kind: 'day',
			number: 2
		});
	});

	it("counts the first night from the game's start: before Day 1, or after it where days open", () => {
		expect([nightNumber(0, false), nightNumber(1, false)]).toEqual([1, 2]);
		expect([nightNumber(1, true), nightNumber(2, true)]).toEqual([1, 2]);
		expect([isFirstNight(0, false), isFirstNight(1, false)]).toEqual([true, false]);
		expect([isFirstNight(1, true), isFirstNight(2, true)]).toEqual([true, false]);
	});
});

describe("players' phase", () => {
	it('reads Setup, a night, a day and Town from the room', () => {
		expect(parsePlayersPhase({ kind: 'setup', number: 3 })).toEqual({ kind: 'setup' });
		expect(parsePlayersPhase({ kind: 'night', number: 2 })).toEqual({ kind: 'night', number: 2 });
		expect(parsePlayersPhase({ kind: 'town', number: 1, extra: 'x' })).toEqual({
			kind: 'town',
			number: 1
		});
	});

	it('drops anything else', () => {
		for (const value of [
			undefined,
			null,
			'day',
			{ kind: 'dusk', number: 1 },
			{ kind: 'day' },
			{ kind: 'day', number: 0 },
			{ kind: 'day', number: 1.5 }
		])
			expect(parsePlayersPhase(value)).toBeUndefined();
	});
});

describe('parseSetupLook', () => {
	it("keeps the Storyteller's three choices for beside Setup and drops anything else", () => {
		expect(parseSetupLook('candles')).toBe('candles');
		expect(parseSetupLook('town')).toBe('town');
		expect(parseSetupLook('dusk')).toBe('dusk');
		expect(parseSetupLook('sun')).toBeUndefined();
		expect(parseSetupLook(undefined)).toBeUndefined();
	});
});
