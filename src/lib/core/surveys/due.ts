/**
 * Which survey this device shows, worked out here from what it knows, so no server learns what a
 * person did. The rules every survey keeps to: never during a game (the caller's part), never the
 * same one twice in two weeks, and never again once it was answered. Different ones may all show in
 * that time (Trevor, 2027-01-01), only not straight after each other.
 */
import { DAY_MS, lastShown, SURVEY_AGAIN_MS, type SurveyRecord } from './record.ts';
import type { LiveSurvey } from './survey.ts';

/** From one survey to a different one, so closing a card doesn't bring up the next. */
export const SURVEY_REST_MS = 60 * 60 * 1000;
/** What someone did longer ago than this is no longer fresh to ask about. */
export const FRESH_MOMENT_MS = 7 * DAY_MS;

/** What the device knows of the person and the page they are on. */
export interface SurveyFacts {
	signedIn: boolean;
	pro: boolean;
	admin: boolean;
	adult: boolean;
	device: 'computer' | 'hand';
	/** The path, such as `/workshop`, and how long they have been on it. */
	page: string;
	seconds: number;
}

/** 0 to 99, the same each time for one device and one survey. */
function lot(seed: number, id: string): number {
	let hash = 2166136261 ^ Math.floor(seed * 2 ** 32);
	for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
	hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
	return ((hash ^ (hash >>> 13)) >>> 0) % 100;
}

function isFor(survey: LiveSurvey, record: SurveyRecord, facts: SurveyFacts): boolean {
	if (survey.adult && !facts.adult) return false;
	if (survey.device !== 'any' && survey.device !== facts.device) return false;
	switch (survey.who) {
		case 'all':
			return true;
		case 'signed-in':
			return facts.signedIn;
		case 'hosts':
			return record.moments.hosted !== undefined;
		case 'pro':
			return facts.pro;
		case 'admins':
			return facts.admin;
	}
}

function isTheMoment(
	{ when, from }: LiveSurvey,
	record: SurveyRecord,
	{ page, seconds }: SurveyFacts,
	now: number
): boolean {
	if (when.kind === 'any') return true;
	if (when.kind === 'page') return page === when.page && seconds >= when.seconds;
	const moment = record.moments[when.did];
	if (!moment || moment.at < from || now - moment.at > FRESH_MOMENT_MS) return false;
	if (when.first ? moment.count !== 1 || record.old : moment.count < when.times) return false;
	if (when.then === 'later') return moment.at < record.opened;
	return when.then === 'next' || moment.at < new Date(now).setHours(0, 0, 0, 0);
}

/** Not shown lately, and never answered: one star is a whole answer. */
function mayShow({ id }: LiveSurvey, { mine }: SurveyRecord, now: number): boolean {
	const before = mine[id];
	return !before || (!before.token && !before.done && now - before.shown >= SURVEY_AGAIN_MS);
}

/** The survey to show now, or undefined: a new one before one they closed. */
export function dueSurvey(
	surveys: readonly LiveSurvey[],
	record: SurveyRecord,
	facts: SurveyFacts,
	now: number
): LiveSurvey | undefined {
	const rested = now - lastShown(record) >= SURVEY_REST_MS;
	const due = surveys.filter((survey) => {
		if (!mayShow(survey, record, now) || now < survey.from) return false;
		if (survey.until !== null && now >= survey.until) return false;
		// Admins trying one out don't wait their turn.
		const trying = survey.who === 'admins';
		if (!trying && (!rested || lot(record.seed, survey.id) >= survey.share)) return false;
		return isFor(survey, record, facts) && isTheMoment(survey, record, facts, now);
	});
	return due.find(({ id }) => !record.mine[id]) ?? due[0];
}

/** The newest shown one with questions left, or a gift to collect, for the Feedback window. */
export function waitingSurvey(
	surveys: readonly LiveSurvey[],
	{ mine }: SurveyRecord,
	now: number
): LiveSurvey | undefined {
	return surveys
		.filter(({ id, until }) => {
			const kept = mine[id];
			return kept && (!kept.done || kept.gift) && (until === null || now < until);
		})
		.sort((a, b) => mine[b.id].shown - mine[a.id].shown)[0];
}
