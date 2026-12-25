import { describe, expect, it } from 'vitest';
import { historyStageEnds } from './history-stages.ts';

describe('historyStageEnds', () => {
	const starts = { game: 100, nights: { 2: 300 } };
	const item = (cursor: number, at: number, days: number) => ({ cursor, at, days });

	// Trevor, 2026-12-24 ("Replay only"): the finished board goes by whole night and day.
	it('gives each night and day once, oldest first, at its last change', () => {
		const newestFirst = [
			item(9, 400, 2),
			item(8, 350, 1),
			item(6, 320, 1),
			item(5, 210, 1),
			item(4, 200, 1),
			item(3, 150, 0),
			item(1, 50, 0)
		];
		expect(historyStageEnds(newestFirst, starts)).toEqual([
			{ phase: { kind: 'setup' }, cursor: 1 },
			{ phase: { kind: 'night', number: 1 }, cursor: 3 },
			{ phase: { kind: 'day', number: 1 }, cursor: 5 },
			{ phase: { kind: 'night', number: 2 }, cursor: 8 },
			{ phase: { kind: 'day', number: 2 }, cursor: 9 }
		]);
	});

	it('is empty with no changes', () => {
		expect(historyStageEnds([], starts)).toEqual([]);
	});
});
