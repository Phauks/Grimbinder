/**
 * Which survey this device shows, worked out here from what it knows, so no server learns what a
 * person did. The rules every survey keeps to: never during a game (the caller's part), one every
 * two weeks at most, and never the same one again once it was shown.
 */
import { isObject } from '#lib/core/data/validate.ts';
import type { Answer, Answers } from './questions.ts';
import { SURVEY_DID, isAnswerToken, type LiveSurvey, type SurveyDid } from './survey.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Nobody is asked more often than this. */
export const SURVEY_GAP_MS = 14 * DAY_MS;
/** What someone did longer ago than this is no longer fresh to ask about. */
export const FRESH_MOMENT_MS = 7 * DAY_MS;
/** Opening the app after this long is coming back. */
export const AWAY_MS = 30 * DAY_MS;

export interface Moment {
	count: number;
	/** The last time. */
	at: number;
}

/** What became of a survey this device showed. */
export interface MySurvey {
	shown: number;
	/** Once they answered: what they send further answers with. */
	token?: string;
	answers: Answers;
	/** They came to the end. */
	done: boolean;
	/** They finished one with a gift, which waits for them to sign in. */
	gift: boolean;
}

/** What this device keeps about surveys. Nothing here is sent but the answers to one. */
export interface SurveyRecord {
	/** A random number, so the same tenth of people isn't asked every time. */
	seed: number;
	/** The app was used here before it noted moments, so a first time might not be one. */
	old: boolean;
	/** When the app was last opened, to the day unless something was noted since. */
	opened: number;
	moments: Partial<Record<SurveyDid, Moment>>;
	mine: Readonly<Record<string, MySurvey>>;
}

const isTime = (raw: unknown): raw is number => typeof raw === 'number' && Number.isFinite(raw);

function readMine(raw: unknown): MySurvey | undefined {
	if (!isObject(raw) || !isTime(raw.shown)) return undefined;
	return {
		shown: raw.shown,
		...(isAnswerToken(raw.token) && { token: raw.token }),
		// The server reads every answer again.
		answers: isObject(raw.answers) ? (raw.answers as Record<string, Answer>) : {},
		done: raw.done === true,
		gift: raw.gift === true
	};
}

/** Undefined when nothing was kept yet, or it can't be read. */
export function readSurveyRecord(raw: unknown): SurveyRecord | undefined {
	if (!isObject(raw) || !isTime(raw.seed) || !isTime(raw.opened)) return undefined;
	const moments: SurveyRecord['moments'] = {};
	for (const did of SURVEY_DID) {
		const moment = isObject(raw.moments) ? raw.moments[did] : undefined;
		if (isObject(moment) && isTime(moment.count) && isTime(moment.at))
			moments[did] = { count: moment.count, at: moment.at };
	}
	const mine: Record<string, MySurvey> = {};
	if (isObject(raw.mine))
		for (const [id, each] of Object.entries(raw.mine)) {
			const read = readMine(each);
			if (read) mine[id] = read;
		}
	return { seed: raw.seed, old: raw.old === true, opened: raw.opened, moments, mine };
}

export function withMoment(record: SurveyRecord, did: SurveyDid, now: number): SurveyRecord {
	const count = (record.moments[did]?.count ?? 0) + 1;
	return { ...record, moments: { ...record.moments, [did]: { count, at: now } } };
}

/**
 * The app opened: after a long time away, that is a moment too. Nothing changes when it was open
 * earlier that day with nothing noted since, so opening a link alone leaves the device as it was.
 */
export function opened(record: SurveyRecord, now: number): SurveyRecord {
	const newer = Object.values(record.moments).some(({ at }) => at >= record.opened);
	if (!newer && now - record.opened < DAY_MS) return record;
	const back = now - record.opened >= AWAY_MS;
	return { ...(back ? withMoment(record, 'came-back', now) : record), opened: now };
}

/** Without surveys that are over, but for a gift still waiting, and the one shown last. */
export function withoutOld(record: SurveyRecord, live: readonly { id: string }[]): SurveyRecord {
	const last = lastShown(record);
	const mine = Object.fromEntries(
		Object.entries(record.mine).filter(
			([id, { gift, shown }]) => gift || shown === last || live.some((each) => each.id === id)
		)
	);
	return { ...record, mine };
}

const lastShown = ({ mine }: SurveyRecord): number =>
	Math.max(0, ...Object.values(mine).map(({ shown }) => shown));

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

/** The survey to show now, or undefined. */
export function dueSurvey(
	surveys: readonly LiveSurvey[],
	record: SurveyRecord,
	facts: SurveyFacts,
	now: number
): LiveSurvey | undefined {
	const rested = now - lastShown(record) >= SURVEY_GAP_MS;
	return surveys.find((survey) => {
		if (record.mine[survey.id] || now < survey.from) return false;
		if (survey.until !== null && now >= survey.until) return false;
		// Admins trying one out don't wait their turn.
		const trying = survey.who === 'admins';
		if (!trying && (!rested || lot(record.seed, survey.id) >= survey.share)) return false;
		return isFor(survey, record, facts) && isTheMoment(survey, record, facts, now);
	});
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
