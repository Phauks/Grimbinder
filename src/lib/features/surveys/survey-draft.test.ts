import { describe, expect, it } from 'vitest';
import { question, surveySettings } from '#lib/core/surveys/survey.test-support.ts';
import { readSurveySettings } from '#lib/core/surveys/survey.ts';
import { answerList } from './answer-list.ts';
import {
	blankQuestion,
	blankSurvey,
	likeSurvey,
	questionReady,
	READY_SURVEYS,
	readySurvey,
	whatsWrong
} from './survey-draft.ts';

const now = new Date(2026, 11, 31, 13).getTime();

describe('a new survey', () => {
	it.each(READY_SURVEYS)('%s can start as it comes', (which) => {
		const settings = readySurvey(which, now);
		expect(whatsWrong(settings)).toBeUndefined();
		expect(readSurveySettings(settings)).toEqual(settings);
	});

	it('says which tab has something to put right', () => {
		const good = surveySettings();
		expect(whatsWrong(good)).toBeUndefined();
		expect(whatsWrong({ ...blankSurvey(now), name: 'Mine' })?.tab).toBe('questions');
		expect(whatsWrong({ ...good, name: ' ' })?.tab).toBe('questions');
		const wordsFirst = [question({ id: 'a', kind: 'words' }), question({ id: 'b', lowOnly: true })];
		expect(whatsWrong({ ...good, questions: wordsFirst })?.tab).toBe('questions');
		expect(whatsWrong({ ...good, from: 10, until: 5 })?.tab).toBe('people');
		expect(whatsWrong({ ...good, stop: 0 })?.tab).toBe('people');
		expect(whatsWrong({ ...good, thanks: '' })?.tab).toBe('thanks');
	});

	it('keeps a question out until it is whole', () => {
		const blank = blankQuestion('one');
		expect(questionReady(blank)).toBe(false);
		expect(questionReady({ ...blank, ask: 'Why?', choices: ['A', 'A'] })).toBe(false);
		expect(questionReady({ ...blank, ask: 'Why?', choices: ['A', 'B'], lowOnly: true })).toBe(true);
	});

	it('starts from another without its past days', () => {
		const like = likeSurvey(surveySettings({ until: 10 }), now);
		expect(like.until).toBeNull();
		expect(like.from).toBeLessThanOrEqual(now);
	});
});

it('lists the answers as a spreadsheet reads them, and never as a formula', () => {
	const settings = surveySettings();
	const list = answerList(
		settings.questions,
		[
			{
				id: '1',
				answers: { easy: 3, way: [0, 1], fix: '=HYPERLINK("x"), "please"' },
				done: true,
				device: 'computer',
				version: '1.0.0',
				account: null
			},
			{ id: '2', answers: { easy: 5 }, done: false, device: 'phone', version: '', account: null }
		],
		{ done: 'Finished', device: 'Device', version: 'Version', yes: 'Yes', no: 'No' }
	);
	expect(list.split('\r\n')).toEqual([
		'How easy was it?,What got in your way?,What should we fix first?,Finished,Device,Version',
		'3,"Joining, Voting","\'=HYPERLINK(""x""), ""please""",Yes,computer,1.0.0',
		'5,,,No,phone,',
		''
	]);
});
