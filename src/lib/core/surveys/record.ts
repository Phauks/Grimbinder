/**
 * What a device keeps for surveys (due.ts reads it), apart from the rest because the screens that
 * note a moment load only this.
 */
import { isObject } from '#lib/core/data/validate.ts';
import type { Answer, Answers } from './questions.ts';

export const DAY_MS = 24 * 60 * 60 * 1000;
/** Opening the app after this long is coming back. */
export const AWAY_MS = 30 * DAY_MS;
/** The same survey never shows twice within this. */
export const SURVEY_AGAIN_MS = 14 * DAY_MS;

/** What someone can do that a survey follows, as the device notes it (features/surveys/moments.ts). */
export const SURVEY_DID = [
	'finished',
	'left-early',
	'left-call',
	'hosted',
	'never-started',
	'published',
	'unsaved',
	'signed-up',
	'came-back'
] as const;
export type SurveyDid = (typeof SURVEY_DID)[number];

export const isAnswerToken = (raw: unknown): raw is string =>
	typeof raw === 'string' && /^[\w-]{20,64}$/.test(raw);

export interface Moment {
	count: number;
	/** The last time. */
	at: number;
}

/** What became of a survey this device showed. */
export interface MySurvey {
	/** The last time. */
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

/** Without surveys that are over, but for a gift still waiting, and any shown lately: an admin may turn one on again. */
export function withoutOld(
	record: SurveyRecord,
	live: readonly { id: string }[],
	now: number
): SurveyRecord {
	const mine = Object.fromEntries(
		Object.entries(record.mine).filter(
			([id, { gift, shown }]) =>
				gift || now - shown < SURVEY_AGAIN_MS || live.some((each) => each.id === id)
		)
	);
	return { ...record, mine };
}

export const lastShown = ({ mine }: SurveyRecord): number =>
	Math.max(0, ...Object.values(mine).map(({ shown }) => shown));
