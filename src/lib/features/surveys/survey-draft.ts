/** New Survey's settings while an admin fills them in, and what is still wrong with them. */
import {
	canBeLow,
	hasChoices,
	readQuestions,
	type Question,
	type QuestionKind
} from '#lib/core/surveys/questions.ts';
import type { SurveyDid } from '#lib/core/surveys/record.ts';
import { MAX_ANSWERS, readSurveySettings, type SurveySettings } from '#lib/core/surveys/survey.ts';
import { dayOf, startOfDay } from '#lib/features/codes/code-draft.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

export function blankQuestion(kind: QuestionKind): Question {
	return {
		id: crypto.randomUUID().slice(0, 8),
		kind,
		ask: '',
		low: '',
		high: '',
		choices: hasChoices(kind) ? ['', ''] : [],
		lowOnly: false,
		skip: kind === 'words'
	};
}

export function blankSurvey(now: number): SurveySettings {
	return {
		name: '',
		questions: [],
		when: { kind: 'did', did: 'finished', first: true, times: 1, then: 'next' },
		who: 'all',
		device: 'any',
		share: 100,
		stop: 200,
		from: startOfDay(dayOf(now)),
		until: null,
		adult: false,
		back: true,
		thanks: t('surveys.ready.thanks'),
		gives: [],
		giftPeople: null
	};
}

/** Surveys that come filled in, for an admin to change (New Survey's menu). */
export const READY_SURVEYS = [
	'first-game',
	'left-early',
	'first-hosting',
	'published',
	'going'
] as const;
export type ReadySurvey = (typeof READY_SURVEYS)[number];

const stars = (ask: string, low: string, high: string): Question => ({
	...blankQuestion('stars'),
	ask,
	low,
	high
});
const howEasy = (ask: string) => stars(ask, t('surveys.ready.hard'), t('surveys.ready.easyEnd'));
const whatToFix = (): Question => ({ ...blankQuestion('words'), ask: t('surveys.ready.fix') });

export function readySurvey(which: ReadySurvey, now: number): SurveySettings {
	const start = { ...blankSurvey(now), name: t(`surveys.start.${which}`) };
	const did = (what: SurveyDid, first: boolean): SurveySettings['when'] => ({
		kind: 'did',
		did: what,
		first,
		times: 1,
		then: 'next'
	});
	switch (which) {
		case 'first-game':
			return {
				...start,
				when: did('finished', true),
				questions: [
					howEasy(t('surveys.ready.easy')),
					{
						...blankQuestion('any'),
						ask: t('surveys.ready.way'),
						choices: [
							t('surveys.ready.joining'),
							t('surveys.ready.voting'),
							t('surveys.ready.character'),
							t('surveys.ready.calls'),
							t('surveys.ready.nothing')
						],
						lowOnly: true
					},
					whatToFix()
				]
			};
		case 'left-early':
			return {
				...start,
				when: did('left-early', false),
				questions: [
					{
						...blankQuestion('one'),
						ask: t('surveys.ready.why'),
						choices: [
							t('surveys.ready.time'),
							t('surveys.ready.stuck'),
							t('surveys.ready.confusing'),
							t('surveys.ready.people')
						]
					},
					whatToFix()
				]
			};
		case 'first-hosting':
			return {
				...start,
				when: did('hosted', true),
				questions: [howEasy(t('surveys.ready.easyHost')), whatToFix()]
			};
		case 'published':
			return {
				...start,
				when: did('published', true),
				questions: [howEasy(t('surveys.ready.easyPublish')), whatToFix()]
			};
		case 'going':
			return {
				...start,
				when: { kind: 'any' },
				questions: [
					stars(t('surveys.ready.like'), t('surveys.ready.bad'), t('surveys.ready.good')),
					whatToFix()
				]
			};
	}
}

/** The same settings for a new survey, from today. */
export function likeSurvey(settings: SurveySettings, now: number): SurveySettings {
	const { until } = settings;
	return {
		...settings,
		from: startOfDay(dayOf(now)),
		until: until !== null && until > now ? until : null
	};
}

export type SurveyTab = 'questions' | 'when' | 'people' | 'thanks';

/** A question's own dialog lets nobody save one that isn't sound by itself. */
export const questionReady = (question: Question): boolean =>
	!!readQuestions([{ ...question, lowOnly: false }]);

/** The first thing to put right, and the tab it is on; undefined when the survey can start. */
export function whatsWrong(s: SurveySettings): { tab: SurveyTab; words: string } | undefined {
	const wrong = (tab: SurveyTab, words: string) => ({ tab, words });
	if (!s.name.trim()) return wrong('questions', t('surveys.wrong.name'));
	const [first, ...others] = s.questions;
	if (!first) return wrong('questions', t('surveys.wrong.questions'));
	if (others.some(({ lowOnly }) => lowOnly) && !canBeLow(first.kind))
		return wrong('questions', t('surveys.wrong.lowOnly'));
	if (!readQuestions(s.questions)) return wrong('questions', t('surveys.wrong.other'));
	if (s.until !== null && s.until <= s.from) return wrong('people', t('surveys.wrong.dates'));
	if (!(s.stop >= 1 && s.stop <= MAX_ANSWERS))
		return wrong('people', t('surveys.wrong.stop', { max: MAX_ANSWERS }));
	if (!s.thanks.trim()) return wrong('thanks', t('surveys.wrong.thanks'));
	return readSurveySettings(s) ? undefined : wrong('when', t('surveys.wrong.other'));
}
