import { describe, expect, it } from 'vitest';
import { DAY_MS, MAX_POLL_ANSWERS, parsePollDraft, winnerOf } from './polls.ts';

const NOW = 1_000_000;
const draft = (extra: object = {}) =>
	parsePollDraft({ question: 'What?', kind: 'words', answers: ['A', 'B'], days: 3, ...extra }, NOW);

describe('a new poll', () => {
	it('is cleaned, with nights soonest first', () => {
		expect(draft({ question: '  Which \n night? ', answers: [' Yes ', 'No'] })).toEqual({
			question: 'Which night?',
			kind: 'words',
			answers: ['Yes', 'No'],
			days: 3
		});
		expect(draft({ answers: ['A', 'B', 'A '] })?.answers).toEqual(['A', 'B']);
		const [soon, later] = [NOW + DAY_MS, NOW + 10 * DAY_MS].map(String);
		expect(draft({ kind: 'times', answers: [later, soon] })?.answers).toEqual([soon, later]);
	});

	it.each([
		['no question', { question: '  ' }],
		['one answer', { answers: ['A'] }],
		['an empty answer', { answers: ['A', 'B', ' '] }],
		['two answers that are the same', { answers: ['A', 'A '] }],
		['too many answers', { answers: Array.from({ length: MAX_POLL_ANSWERS + 1 }, String) }],
		['a night gone by', { kind: 'times', answers: ['5', String(NOW + 5)] }],
		['words for a night', { kind: 'times', answers: ['Friday', 'Saturday'] }],
		['words for a game', { kind: 'games', answers: ['Two Cabins', 'mafia'] }],
		['a length not offered', { days: 30 }],
		['a kind not offered', { kind: 'pictures' }]
	])('is refused with %s', (_, extra) => {
		expect(draft(extra)).toBeUndefined();
	});
});

describe('the winner', () => {
	const poll = (...picks: number[]) => ({
		answers: picks.map((n, i) => ({ value: String(i), picks: n, mine: false }))
	});
	it('is the answer most picked, the first on a tie, and none before anyone picks', () => {
		expect(winnerOf(poll(1, 4, 4))?.value).toBe('1');
		expect(winnerOf(poll(0, 0))).toBeUndefined();
	});
});
