import { afterEach, describe, expect, it } from 'vitest';
import type { DayEntry, Game } from '#lib/core/model/index.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { playerNominations } from './player-nominations.svelte.ts';

// Trevor, 2026-12-24: "Do not allow nominations until storyteller has opened nominations (may be
// tied to a timer, day timer, etc.)".

/** The app opened afresh: it reads what the last one kept. */
const reopened = () => new (playerNominations.constructor as new () => typeof playerNominations)();
const gameId = 'g1';
const gameWith = (...entries: Partial<DayEntry>[]) =>
	({ gameId, today: { entries } }) as unknown as Game;
const game = gameWith();
const day = (number: number) => ({ kind: 'day', number }) as const;

afterEach(() => localStorage.clear());

describe('whether today’s nominations are open', () => {
	it('is once the Storyteller opens them, that day only, a reload included', () => {
		const app = reopened();
		expect(app.stage(game, day(1))).toBe('closed');
		app.open(gameId, 1);
		for (const one of [app, reopened()]) {
			expect(one.stage(game, day(1))).toBe('open');
			expect(one.stage(game, day(2))).toBe('closed');
		}
		expect(app.stage(game, { kind: 'night', number: 2 })).toBe('not-day');
		expect(app.stage(game, { kind: 'setup' })).toBe('not-day');
	});

	it('is once the Storyteller records one', () => {
		expect(reopened().stage(gameWith({ kind: 'nomination' }), day(1))).toBe('open');
	});

	it('is when the town is called, in a game set to open them with it', () => {
		const town = { kind: 'town', number: 1 } as const;
		expect(reopened().stage(game, town)).toBe('closed');
		gameSettings.set(gameId, { nominationsWithTown: true });
		expect(reopened().stage(game, town)).toBe('open');
		expect(reopened().stage(game, day(1))).toBe('closed');
	});
});
