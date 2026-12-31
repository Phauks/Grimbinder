import { describe, expect, it } from 'vitest';
import lastOrders from '#lib/core/data/games/last-orders.game.json';
import { stoppedIn } from '#lib/core/words/stopped-words.ts';
import { busy } from '#lib/i18n/messages/en/busy.ts';
import { busyLines, busyQuestions, LINES, QUESTIONS } from './busy-questions.ts';

const under = (start: string) =>
	Object.entries(busy).flatMap(([key, text]) =>
		key.startsWith(start) && typeof text === 'string' ? [text] : []
	);
const questions = under('busy.question.');
const lines = under('busy.line.');

describe('the questions that keep everyone busy', () => {
	it('are all dealt out before any comes again', () => {
		expect([questions.length, lines.length]).toEqual([QUESTIONS, LINES]);
		const asked = Array.from({ length: QUESTIONS / 2 }, () => busyQuestions(8, 2, false)).flat();
		const titles = asked.map((q) => (q.kind === 'ask' ? q.title : ''));
		expect(new Set(titles)).toEqual(new Set(questions));
	});

	it('are as many as the real question asks for', () => {
		expect(busyQuestions(5, 3, true)[0]).toMatchObject({ kind: 'ask', count: 3, orNoOne: true });
		expect(busyLines(12)).toHaveLength(3);
	});

	it('fit the card, and name no character', () => {
		const names = lastOrders.characters.map((c) => c.name.toLowerCase());
		for (const text of [...questions, ...lines]) {
			expect(text.length, text).toBeLessThanOrEqual(42);
			expect(stoppedIn(text), text).toBeUndefined();
			expect(
				names.filter((name) => text.toLowerCase().includes(name)),
				text
			).toEqual([]);
		}
	});
});
