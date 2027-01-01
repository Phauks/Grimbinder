import { describe, expect, it } from 'vitest';
import { dueSurvey, SURVEY_GAP_MS, waitingSurvey, type SurveyFacts } from './due.ts';
import {
	AWAY_MS,
	opened,
	readSurveyRecord,
	withMoment,
	withoutOld,
	type MySurvey,
	type SurveyRecord
} from './record.ts';
import { liveSurvey, type LiveSurvey, type SurveySettings, type SurveyWhen } from './survey.ts';
import { surveySettings } from './survey.test-support.ts';

const NOW = new Date(2027, 0, 20, 12).getTime();
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const record = (change: Partial<SurveyRecord> = {}): SurveyRecord => ({
	seed: 0.5,
	old: false,
	opened: NOW - HOUR,
	moments: {},
	mine: {},
	...change
});
const facts = (change: Partial<SurveyFacts> = {}): SurveyFacts => ({
	signedIn: false,
	pro: false,
	admin: false,
	adult: false,
	device: 'computer',
	page: '/',
	seconds: 5,
	...change
});
const survey = (change: Partial<SurveySettings> = {}, id = 's'): LiveSurvey =>
	liveSurvey(id, surveySettings(change), 0);
const mine = (change: Partial<MySurvey> = {}): MySurvey => ({
	shown: NOW - DAY,
	answers: {},
	done: false,
	gift: false,
	...change
});
const due = (one: LiveSurvey, kept = record(), known = facts()) =>
	dueSurvey([one], kept, known, NOW) !== undefined;
const did = (change: Partial<Extract<SurveyWhen, { kind: 'did' }>> = {}): SurveyWhen => ({
	kind: 'did',
	did: 'finished',
	first: false,
	times: 1,
	then: 'next',
	...change
});

describe('the survey a device shows', () => {
	it('is one it never showed, at most every two weeks', () => {
		expect(due(survey())).toBe(true);
		expect(due(survey(), record({ mine: { s: mine({ shown: 1 }) } }))).toBe(false);
		const other = (ago: number) => record({ mine: { other: mine({ shown: NOW - ago }) } });
		expect(due(survey(), other(SURVEY_GAP_MS - 1))).toBe(false);
		expect(due(survey(), other(SURVEY_GAP_MS))).toBe(true);
	});

	it('runs now', () => {
		expect(due(survey({ from: NOW + 1 }))).toBe(false);
		expect(due(survey({ until: NOW }))).toBe(false);
	});

	it('is for this person and device', () => {
		expect(due(survey({ who: 'signed-in' }))).toBe(false);
		expect(due(survey({ who: 'signed-in' }), record(), facts({ signedIn: true }))).toBe(true);
		expect(due(survey({ who: 'pro' }), record(), facts({ signedIn: true }))).toBe(false);
		expect(due(survey({ who: 'hosts' }))).toBe(false);
		const host = record({ moments: { hosted: { count: 1, at: 1 } } });
		expect(due(survey({ who: 'hosts' }), host)).toBe(true);
		expect(due(survey({ device: 'hand' }))).toBe(false);
		expect(due(survey({ adult: true }))).toBe(false);
	});

	it('lets an admin try one straight away', () => {
		const busy = record({ mine: { other: mine() } });
		const trial = survey({ who: 'admins', share: 10 });
		expect(due(trial, busy, facts({ admin: true }))).toBe(true);
		expect(due(trial, busy)).toBe(false);
	});

	it('asks about as many people as it should', () => {
		const asked = Array.from({ length: 2000 }, (_, i) => record({ seed: i / 2000 })).filter((one) =>
			due(survey({ share: 25 }), one)
		);
		expect(asked.length).toBeGreaterThan(400);
		expect(asked.length).toBeLessThan(600);
	});

	it('follows a page someone stays on', () => {
		const one = survey({ when: { kind: 'page', page: '/workshop', seconds: 30 } });
		expect(due(one, record(), facts({ page: '/workshop', seconds: 29 }))).toBe(false);
		expect(due(one, record(), facts({ page: '/workshop', seconds: 30 }))).toBe(true);
		expect(due(one, record(), facts({ page: '/library', seconds: 99 }))).toBe(false);
	});

	it('follows what someone just did', () => {
		const at = NOW - 60_000;
		const played = (count: number, change: Partial<SurveyRecord> = {}) =>
			record({ moments: { finished: { count, at } }, ...change });
		expect(due(survey({ when: did() }))).toBe(false);
		expect(due(survey({ when: did() }), played(1))).toBe(true);
		expect(due(survey({ when: did({ times: 3 }) }), played(2))).toBe(false);
		expect(due(survey({ when: did({ times: 3 }) }), played(4))).toBe(true);
		// Before the survey began, or too long ago to remember.
		expect(due(survey({ when: did(), from: at + 1 }), played(1))).toBe(false);
		const stale = record({ moments: { finished: { count: 1, at: NOW - 8 * DAY } } });
		expect(due(survey({ when: did() }), stale)).toBe(false);
	});

	it('takes a first time only where it is sure of it', () => {
		const first = survey({ when: did({ first: true }) });
		const played = (count: number, old = false) =>
			record({ old, moments: { finished: { count, at: NOW - 1 } } });
		expect(due(first, played(1))).toBe(true);
		expect(due(first, played(2))).toBe(false);
		expect(due(first, played(1, true))).toBe(false);
	});

	it('can wait for the next time they open the app, or the next day', () => {
		const at = (time: number, open: number) =>
			record({ opened: open, moments: { finished: { count: 1, at: time } } });
		const later = survey({ when: did({ then: 'later' }) });
		expect(due(later, at(NOW - HOUR, NOW - 2 * HOUR))).toBe(false);
		expect(due(later, at(NOW - 2 * HOUR, NOW - HOUR))).toBe(true);
		const day = survey({ when: did({ then: 'day' }) });
		expect(due(day, at(NOW - 11 * HOUR, NOW))).toBe(false);
		expect(due(day, at(NOW - 13 * HOUR, NOW))).toBe(true);
	});
});

describe('what a device keeps about surveys', () => {
	it('notes someone coming back after a month', () => {
		const back = opened(record({ opened: NOW - AWAY_MS }), NOW);
		expect(back.moments['came-back']).toEqual({ count: 1, at: NOW });
		expect(back.opened).toBe(NOW);
		expect(opened(record(), NOW).moments).toEqual({});
		// Opened again that day, with nothing noted since: nothing to change.
		expect(opened(record(), NOW)).toEqual(record());
		const did = record({ moments: { finished: { count: 1, at: NOW - 1 } } });
		expect(opened(did, NOW).opened).toBe(NOW);
	});

	it('reads back as it was kept, and as nothing when damaged', () => {
		const kept = withMoment(
			record({ mine: { s: mine({ token: 'a'.repeat(24), answers: { easy: 4 } }) } }),
			'hosted',
			NOW
		);
		expect(readSurveyRecord(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
		expect(readSurveyRecord({ seed: 'x' })).toBeUndefined();
		expect(readSurveyRecord(null)).toBeUndefined();
	});

	it('forgets surveys that are over, but not a gift or when it last asked', () => {
		const full = record({
			mine: {
				over: mine({ shown: 1 }),
				gift: mine({ shown: 2, done: true, gift: true }),
				live: mine({ shown: 3 }),
				last: mine({ shown: 4 })
			}
		});
		expect(Object.keys(withoutOld(full, [{ id: 'live' }]).mine)).toEqual(['gift', 'live', 'last']);
	});

	it('keeps one that was closed waiting until its last day', () => {
		const closed = record({ mine: { s: mine({ answers: { easy: 5 } }) } });
		expect(waitingSurvey([survey()], closed, NOW)?.id).toBe('s');
		expect(waitingSurvey([survey({ until: NOW })], closed, NOW)).toBeUndefined();
		expect(waitingSurvey([survey()], record(), NOW)).toBeUndefined();
		const done = record({ mine: { s: mine({ done: true }) } });
		expect(waitingSurvey([survey()], done, NOW)).toBeUndefined();
		// Its gift is still to collect, for whoever wasn't signed in.
		const owed = record({ mine: { s: mine({ done: true, gift: true }) } });
		expect(waitingSurvey([survey()], owed, NOW)?.id).toBe('s');
	});
});
