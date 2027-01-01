import type { Question } from './questions.ts';
import type { SurveySettings } from './survey.ts';

export const question = (change: Partial<Question> & Pick<Question, 'id'>): Question => ({
	kind: 'stars',
	ask: 'How easy was it?',
	low: '',
	high: '',
	choices: [],
	lowOnly: false,
	skip: false,
	...change
});

/** Settings an admin might send: stars, what got in the way after a low answer, and their words. */
export const surveySettings = (change: Partial<SurveySettings> = {}): SurveySettings => ({
	name: 'First game',
	questions: [
		question({ id: 'easy', low: 'Hard', high: 'Easy' }),
		question({
			id: 'way',
			kind: 'any',
			ask: 'What got in your way?',
			choices: ['Joining', 'Voting', 'Nothing'],
			lowOnly: true
		}),
		question({ id: 'fix', kind: 'words', ask: 'What should we fix first?', skip: true })
	],
	when: { kind: 'any' },
	who: 'all',
	device: 'any',
	share: 100,
	stop: 200,
	from: 0,
	until: null,
	adult: false,
	back: true,
	thanks: 'Thanks for helping',
	gives: [{ kind: 'mark', word: 'Playtester', length: null }],
	giftPeople: null,
	...change
});
