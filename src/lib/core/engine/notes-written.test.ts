import { describe, expect, it } from 'vitest';
import { newGame, run } from '#lib/core/model/fixtures.test-support.ts';
import { undo, type GameSession } from './log.ts';
import { noteKey, notesWritten } from './notes-written.ts';

const words = { title: '', text: 'x', hidden: false };
const days = (s: GameSession) =>
	Object.fromEntries([...notesWritten(s.log)].map(([key, when]) => [key, when.days]));

// Trevor, 2026-12-23: notes "by day and night".
describe('notesWritten', () => {
	it('says how many days had begun, the same after an edit', () => {
		const { session, ctx, seats } = newGame(5);
		const s = run(
			session,
			ctx,
			{ type: 'SetGameNote', ...words },
			{ type: 'NewDay' },
			{ type: 'SetSeatNote', seatId: seats[1], ...words },
			{ type: 'NewDay' },
			{ type: 'SetGameNote', noteId: 'n1', ...words, text: 'changed' }
		);
		expect(days(s)).toEqual({ 'game/n1': 0, [noteKey(seats[1], 'n1')]: 1 });
	});

	it('goes with a note given to someone else, and back', () => {
		const { session, ctx, seats } = newGame(5);
		const given = run(
			session,
			ctx,
			{ type: 'SetGameNote', ...words },
			{ type: 'NewDay' },
			{ type: 'MoveNote', noteId: 'n1', from: 'game', to: seats[0] }
		);
		expect(days(given)).toEqual({ [noteKey(seats[0], 'n1')]: 0 });
		expect(days(undo(given))).toEqual({ 'game/n1': 0 });
	});

	it('starts again for a new note under a deleted one’s id', () => {
		const { session, ctx } = newGame(5);
		const s = run(
			session,
			ctx,
			{ type: 'SetGameNote', ...words },
			{ type: 'DeleteGameNote', noteId: 'n1' },
			{ type: 'NewDay' },
			{ type: 'SetGameNote', ...words }
		);
		expect(days(s)).toEqual({ 'game/n1': 1 });
	});

	it('orders notes as they were written', () => {
		const { session, ctx, seats } = newGame(5);
		const s = run(
			session,
			ctx,
			{ type: 'SetSeatNote', seatId: seats[2], ...words },
			{ type: 'SetGameNote', ...words }
		);
		const written = notesWritten(s.log);
		expect(written.get('game/n1')!.order).toBeGreaterThan(
			written.get(noteKey(seats[2], 'n1'))!.order
		);
	});
});
