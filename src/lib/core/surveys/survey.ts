/**
 * Short surveys admins build in the app (plan M222; Trevor, 2026-12-29: "so we can diagnose even
 * when users don't have issues"). One shows as a small card in the corner, where the first press is
 * already a whole answer and the other questions are offered after it (Trevor, 2026-12-31: "allow
 * only doing star, or also reviewing the additional questions").
 *
 * The device works out whom a survey is for (due.ts), so nothing about what a person does is sent.
 * What everyone gets for finishing is the same whatever they answered, and no survey asks for a
 * rating in a store: Google Play doesn't allow rewarding those
 * (support.google.com/googleplay/android-developer/answer/9898684).
 */
import { isObject } from '#lib/core/data/validate.ts';
import {
	readRewards,
	shownReward,
	type Reward,
	type RewardKind,
	type RewardResult,
	type ShownReward
} from '#lib/core/promo/rewards.ts';
import { plainText } from '#lib/core/workshop/plain-text.ts';
import { readQuestions, type Answers, type Question } from './questions.ts';

/** `GET` -> `LiveSurveys`: every survey running now, the same list for everyone but admins. */
export const SURVEYS_API = '/api/surveys';
/** `POST` `{ id }`: a card was shown. Counted, with nothing about whom. */
export const SURVEY_SEEN_API = '/api/surveys/seen';
/** `POST` a `SurveyAnswer`. */
export const SURVEY_ANSWER_API = '/api/surveys/answer';
/** `POST` `{ id, token }`, signed in -> `SurveyGift`, or a `SurveyGiftRefusal` with 409. */
export const SURVEY_GIFT_API = '/api/surveys/gift';
/** For admins: `POST` a `SurveyAsk`. */
export const ADMIN_SURVEYS_API = '/api/admin/surveys';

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

export const SURVEY_THEN = ['next', 'later', 'day'] as const;
/** Once they are out of the game, the next time they open the app, or the next day. */
export type SurveyThen = (typeof SURVEY_THEN)[number];

export type SurveyWhen =
	/** `first`: only the first time they ever did it; otherwise from the `times`th time on. */
	| { kind: 'did'; did: SurveyDid; first: boolean; times: number; then: SurveyThen }
	/** On this page of the app for so many seconds. */
	| { kind: 'page'; page: string; seconds: number }
	| { kind: 'any' };

export const SURVEY_WHO = ['all', 'signed-in', 'hosts', 'pro', 'admins'] as const;
/** `admins`: to try one before everyone gets it. */
export type SurveyWho = (typeof SURVEY_WHO)[number];
export const SURVEY_DEVICES = ['any', 'computer', 'hand'] as const;
/** `hand` is a phone or a tablet. */
export type SurveyDevice = (typeof SURVEY_DEVICES)[number];
/** How many in a hundred of the people it fits are asked. */
export const SURVEY_SHARES = [10, 25, 50, 100] as const;

export const MAX_SURVEY_NAME = 60;
export const MAX_SURVEY_HEADING = 40;
export const MAX_TIMES = 50;
export const MIN_SECONDS = 5;
export const MAX_SECONDS = 300;
/** The most answers one survey takes. */
export const MAX_ANSWERS = 2000;
const MAX_GIFTS = 1_000_000;

/** Everything about a survey. */
export interface SurveySettings {
	/** Only admins see it. */
	name: string;
	questions: Question[];
	when: SurveyWhen;
	who: SurveyWho;
	device: SurveyDevice;
	share: number;
	/** It stops once this many people answered. */
	stop: number;
	/** From this moment, and until this one; null for no end. */
	from: number;
	until: number | null;
	adult: boolean;
	/** Someone signed in may let the admins write back to them. */
	back: boolean;
	/** What the card says at the end. */
	thanks: string;
	/** What everyone who finishes gets; none for only a thank you. */
	gives: Reward[];
	/** How many people can get it; null for no limit. */
	giftPeople: number | null;
}

/** What a survey can give: whatever a code can, but for what an admin hands over in person. */
export const SURVEY_REWARDS = [
	'pro',
	'mark',
	'items',
	'group',
	'storage'
] as const satisfies readonly RewardKind[];

const whole = (raw: unknown, min: number, max: number): number | undefined =>
	typeof raw === 'number' && Number.isInteger(raw) && raw >= min && raw <= max ? raw : undefined;
const oneOf = <T>(list: readonly T[], raw: unknown): T | undefined =>
	list.find((each) => each === raw);

/** A page of the app, such as `/workshop`. */
const isPage = (raw: unknown): raw is string =>
	typeof raw === 'string' && raw.length <= 60 && /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(raw);

function readWhen(raw: unknown): SurveyWhen | undefined {
	if (!isObject(raw)) return undefined;
	if (raw.kind === 'any') return { kind: 'any' };
	if (raw.kind === 'page') {
		const seconds = whole(raw.seconds, MIN_SECONDS, MAX_SECONDS);
		return seconds && isPage(raw.page) ? { kind: 'page', page: raw.page, seconds } : undefined;
	}
	const did = oneOf(SURVEY_DID, raw.did);
	const then = oneOf(SURVEY_THEN, raw.then);
	const times = whole(raw.times, 1, MAX_TIMES);
	return raw.kind === 'did' && did && then && times
		? { kind: 'did', did, first: raw.first === true, times, then }
		: undefined;
}

/** The gifts; `[]` for none, undefined for one a survey can't give. */
function readGives(raw: unknown): Reward[] | undefined {
	if (Array.isArray(raw) && raw.length === 0) return [];
	const gives = readRewards(raw);
	if (!gives?.every(({ kind }) => oneOf<RewardKind>(SURVEY_REWARDS, kind))) return undefined;
	// Someone with Pro already is never turned away after answering.
	return gives.map((reward) => (reward.kind === 'pro' ? { ...reward, had: 'after' } : reward));
}

/** Undefined unless every setting is sound. */
export function readSurveySettings(raw: unknown): SurveySettings | undefined {
	if (!isObject(raw)) return undefined;
	const name = plainText(raw.name, MAX_SURVEY_NAME);
	const thanks = plainText(raw.thanks, MAX_SURVEY_HEADING);
	const questions = readQuestions(raw.questions);
	const when = readWhen(raw.when);
	const who = oneOf(SURVEY_WHO, raw.who);
	const device = oneOf(SURVEY_DEVICES, raw.device);
	const share = oneOf<number>(SURVEY_SHARES, raw.share);
	const stop = whole(raw.stop, 1, MAX_ANSWERS);
	const from = whole(raw.from, 0, Number.MAX_SAFE_INTEGER);
	const until = raw.until === null ? null : whole(raw.until, 1, Number.MAX_SAFE_INTEGER);
	const giftPeople = raw.giftPeople === null ? null : whole(raw.giftPeople, 1, MAX_GIFTS);
	const gives = readGives(raw.gives);
	if (!name || !thanks || !questions || !when || !who || !device || !share || !stop || !gives)
		return undefined;
	if (from === undefined || until === undefined || giftPeople === undefined) return undefined;
	if (until !== null && until <= from) return undefined;
	return {
		name,
		questions,
		when,
		who,
		device,
		share,
		stop,
		from,
		until,
		adult: raw.adult === true,
		back: raw.back === true,
		thanks,
		gives,
		giftPeople
	};
}

export type SurveyState = 'on' | 'off' | 'not-yet' | 'ended' | 'full';

export function surveyState(
	{ from, until, stop }: Pick<SurveySettings, 'from' | 'until' | 'stop'>,
	on: boolean,
	started: number,
	now: number
): SurveyState {
	if (until !== null && now >= until) return 'ended';
	if (started >= stop) return 'full';
	if (!on) return 'off';
	return now < from ? 'not-yet' : 'on';
}

/** A survey as every device gets it: without its name, or how far along it is. */
export interface LiveSurvey extends Omit<
	SurveySettings,
	'name' | 'stop' | 'gives' | 'giftPeople' | 'share'
> {
	id: string;
	share: number;
	/** None once as many people got it as can. */
	gives: ShownReward[];
}
export interface LiveSurveys {
	surveys: LiveSurvey[];
}

export function liveSurvey(id: string, settings: SurveySettings, gifts: number): LiveSurvey {
	const { questions, when, who, device, share, from, until, adult, back, thanks } = settings;
	const { gives, giftPeople } = settings;
	const left = giftPeople === null || gifts < giftPeople;
	return {
		id,
		questions,
		when,
		who,
		device,
		share,
		from,
		until,
		adult,
		back,
		thanks,
		gives: left ? gives.map(shownReward) : []
	};
}

/** What an answer was sent from, and nothing finer. */
export const ANSWER_DEVICES = ['computer', 'tablet', 'phone'] as const;
export type AnswerDevice = (typeof ANSWER_DEVICES)[number];

/** Sent after every question, each time with all of them so far. */
export interface SurveyAnswer {
	id: string;
	/** Made up by the device for this survey alone, so a later answer joins the ones before it. */
	token: string;
	answers: Answers;
	/** They came to the end. */
	done: boolean;
	device: AnswerDevice;
	version: string;
	/** Their account goes with the answer, so an admin can write back. */
	back: boolean;
}

export const isAnswerToken = (raw: unknown): raw is string =>
	typeof raw === 'string' && /^[\w-]{20,64}$/.test(raw);
export const readAnswerDevice = (raw: unknown): AnswerDevice | undefined =>
	oneOf(ANSWER_DEVICES, raw);
/** A version of the app, such as `1.0.0.RC1`. */
export const readVersion = (raw: unknown): string =>
	typeof raw === 'string' && /^[\w.+-]{1,24}$/.test(raw) ? raw : '';

export interface SurveyGift {
	rewards: ShownReward[];
	results: (RewardResult | null)[];
}
export type SurveyGiftRefusal =
	/** The survey or this answer is gone, or the answer's gift went to another account. */
	| 'gone'
	/** It has questions left. */
	| 'unfinished'
	/** They got it with another account on the same mailbox. */
	| 'yours'
	| 'none-left'
	| 'suspended';

export interface SurveySummary {
	id: string;
	settings: SurveySettings;
	on: boolean;
	madeAt: number;
	/** Cards shown. */
	seen: number;
	/** People who answered the first question, and who came to the end. */
	started: number;
	finished: number;
	gifts: number;
}

/** One person's answers, as admins see them. */
export interface ShownAnswer {
	id: string;
	answers: Answers;
	done: boolean;
	device: AnswerDevice;
	version: string;
	/** Only when they said the admins can write back. */
	account: { id: string; username: string | null } | null;
}
export interface SurveyDetails extends SurveySummary {
	/** The newest day first. */
	answers: ShownAnswer[];
}

export type SurveyAsk =
	| { ask: 'list' }
	| { ask: 'one'; id: string }
	| { ask: 'make'; settings: SurveySettings }
	/** Its questions stay as they are once someone has answered them. */
	| { ask: 'change'; id: string; settings: SurveySettings }
	| { ask: 'switch'; id: string; on: boolean }
	/** The survey and every answer. */
	| { ask: 'remove'; id: string }
	| { ask: 'drop-answer'; id: string; answer: string };
export interface AdminSurveys {
	surveys: SurveySummary[];
	/** The one just made. */
	made?: string;
}
