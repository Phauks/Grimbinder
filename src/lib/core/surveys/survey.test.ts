import { describe, expect, it } from 'vitest';
import {
	type Answers,
	answeredAll,
	askedOf,
	nextQuestion,
	readAnswers,
	readQuestions,
	tally
} from './questions.ts';
import { liveSurvey, readSurveySettings, surveyState } from './survey.ts';
import { question, surveySettings } from './survey.test-support.ts';

const settings = surveySettings();
const { questions } = settings;
const ids = (list: { id: string }[]) => list.map(({ id }) => id);

describe('the settings of a survey', () => {
	it('read back as they were made', () => {
		expect(readSurveySettings(JSON.parse(JSON.stringify(settings)))).toEqual(settings);
		expect(readSurveySettings({ ...settings, gives: [] })?.gives).toEqual([]);
	});

	it.each([
		['no name', { name: ' ' }],
		['no questions', { questions: [] }],
		['a last day before the first', { from: 10, until: 5 }],
		['more answers than one takes', { stop: 2001 }],
		['a page that isn’t in the app', { when: { kind: 'page', page: '//else.where', seconds: 9 } }],
		['a gift handed over in person', { gives: [{ kind: 'other', text: 'A pin', how: '' }] }]
	])('are refused with %s', (_, change) => {
		expect(readSurveySettings({ ...settings, ...change })).toBeUndefined();
	});

	it('ask a follow-up only after something that can be low', () => {
		const second = question({ id: 'b', kind: 'words', lowOnly: true });
		expect(readQuestions([question({ id: 'a' }), second])).toHaveLength(2);
		expect(readQuestions([question({ id: 'a', kind: 'words' }), second])).toBeUndefined();
		expect(readQuestions([second])).toBeUndefined();
	});

	it('need two different choices, and an id of its own for each question', () => {
		const one = (choices: string[]) => [question({ id: 'a', kind: 'one', choices })];
		expect(readQuestions(one(['Yes', 'No']))).toHaveLength(1);
		expect(readQuestions(one(['Yes']))).toBeUndefined();
		expect(readQuestions(one(['Yes', 'Yes']))).toBeUndefined();
		expect(readQuestions([question({ id: 'a' }), question({ id: 'a' })])).toBeUndefined();
	});

	it('reach devices without the name, how many answers it wants or a gift that ran out', () => {
		const live = liveSurvey('s', { ...settings, giftPeople: 5 }, 4);
		expect(live).not.toHaveProperty('name');
		expect(live).not.toHaveProperty('stop');
		expect(live.gives).toHaveLength(1);
		expect(liveSurvey('s', { ...settings, giftPeople: 5 }, 5).gives).toEqual([]);
	});

	it('say whether it runs', () => {
		const dated = { from: 10, until: 20, stop: 3 };
		expect(surveyState(dated, true, 0, 5)).toBe('not-yet');
		expect(surveyState(dated, true, 2, 15)).toBe('on');
		expect(surveyState(dated, false, 2, 15)).toBe('off');
		expect(surveyState(dated, true, 3, 15)).toBe('full');
		expect(surveyState(dated, true, 3, 20)).toBe('ended');
	});
});

describe('answers', () => {
	it('are whole with the first question alone when nothing else has to be answered', () => {
		expect(answeredAll(questions, { easy: 5 })).toBe(true);
		expect(answeredAll(questions, { easy: 2 })).toBe(false);
		expect(answeredAll(questions, { easy: 2, way: [0] })).toBe(true);
	});

	it('lead to the next question that fits them', () => {
		expect(ids(askedOf(questions, {}))).toEqual(['easy', 'way', 'fix']);
		expect(nextQuestion(questions, { easy: 5 }, 'easy')?.id).toBe('fix');
		expect(nextQuestion(questions, { easy: 4 }, 'easy')?.id).toBe('way');
		expect(nextQuestion(questions, { easy: 4 }, 'fix')).toBeUndefined();
	});

	it('drop what isn’t an answer, and need the first', () => {
		expect(readAnswers(questions, { easy: 3, way: [2, 0, 2], fix: ' ', other: 1 })).toEqual({
			easy: 3,
			way: [0, 2]
		});
		// Not asked after five stars.
		expect(readAnswers(questions, { easy: 5, way: [0] })).toEqual({ easy: 5 });
		expect(readAnswers(questions, { easy: 6 })).toBeUndefined();
		expect(readAnswers(questions, { fix: 'The map' })).toBeUndefined();
		expect(readAnswers(questions, { easy: 1, way: [3] })).toEqual({ easy: 1 });
	});

	it('add up', () => {
		const all: Answers[] = [{ easy: 5 }, { easy: 2, way: [0, 1] }, { easy: 2, way: [1] }];
		const stars = tally(questions[0], all);
		expect(stars.average).toBe(3);
		expect(stars.counts.map(({ n }) => n)).toEqual([1, 0, 0, 2, 0]);
		expect(tally(questions[1], all)).toEqual({
			people: 2,
			counts: [
				{ value: 0, n: 1 },
				{ value: 1, n: 2 },
				{ value: 2, n: 0 }
			]
		});
		const yes = question({ id: 'q', kind: 'yes-no' });
		expect(tally(yes, [{ q: false }]).counts).toEqual([
			{ value: true, n: 0 },
			{ value: false, n: 1 }
		]);
	});
});
