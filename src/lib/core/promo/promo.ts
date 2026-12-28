/**
 * Codes an admin hands out, on printed cards or as one word to share, when nobody knows yet who
 * will use them (plan M216; Trevor, 2026-12-27). They are free: a code is never sold, because
 * Stripe restricts gift cards and stored value (stripe.com/legal/restricted-businesses).
 *
 * A person types a code on `/use-a-code`, or opens a link with it after the `#`, which never reaches the
 * server's logs. Every request carries it in its body.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { normaliseGroupCode } from '#lib/core/protocol/groups/groups-protocol.ts';
import { plainText } from '#lib/core/workshop/plain-text.ts';
import { readRewards, type Reward, type RewardResult, type ShownReward } from './rewards.ts';

/** `POST` `{ code }` -> `PromoLook`; signed in or not. */
export const PROMO_LOOK_API = '/api/codes/look';
/** `POST` `{ code, choice? }` -> `PromoUsed`, or a `PromoRefusal` with 409. */
export const PROMO_USE_API = '/api/codes/use';
/** For admins: `POST` a `PromoAsk`. */
export const ADMIN_PROMO_API = '/api/admin/codes';

/** 32 characters, so a random byte picks one evenly, and none that read alike. */
export const PROMO_LETTERS = 'ABCDEFGHIJKMNPQRSTUVWXYZ23456789';
/** 8 characters are 40 random bits, 12 are 60 and 16 are 80. */
export const PROMO_LENGTHS = [8, 12, 16] as const;
export const MAX_PROMO_START = 10;
export const PROMO_WORD = { min: 5, max: 20 } as const;
export const MAX_PROMO_CODES = 2000;
const MAX_CODE = MAX_PROMO_START + 16;

/** The code as typed, pasted or in a link, in capitals without spaces or dashes; '' for none. */
export const bareCode = (raw: string): string => raw.replace(/[\s-]/g, '').toUpperCase();

/** A code as a request carries it; undefined when no code could read like that. */
export function readCode(raw: unknown): string | undefined {
	if (typeof raw !== 'string' || raw.length > 100) return undefined;
	const code = bareCode(raw);
	return /^[A-Z0-9]+$/.test(code) && code.length >= PROMO_WORD.min && code.length <= MAX_CODE
		? code
		: undefined;
}

/** `EXPO K7QM 2XRD 9FHT`: what it starts with, then fours. A shared word stays whole. */
export function shownCode(code: string, start?: string): string {
	if (start === undefined) return code;
	const rest = code.slice(start.length).match(/.{1,4}/g) ?? [];
	return [...(start ? [start] : []), ...rest].join(' ');
}

const PROMO_PATH = '/use-a-code';
/** The link that opens the page with the code filled in, also on a card as its QR code. */
export const promoLink = (origin: string, code: string): string => `${origin}${PROMO_PATH}#${code}`;

export const PROMO_WHO = ['anyone', 'new', 'no-pro', 'group'] as const;
export type PromoWho = (typeof PROMO_WHO)[number];

/** The page's words, before and after someone uses the code. */
export interface PromoWords {
	heading: string;
	message: string;
	button: string;
	doneHeading: string;
	doneMessage: string;
	/** A button afterwards, to a page of the app; '' for none. */
	link: string;
	path: string;
}
export const MAX_PROMO_HEADING = 40;
export const MAX_PROMO_MESSAGE = 120;
export const MAX_PROMO_BUTTON = 30;

export const CARD_LOOKS = ['light', 'dark', 'gold'] as const;
export type CardLook = (typeof CARD_LOOKS)[number];
export const CARD_SIZES = ['card', 'postcard', 'sticker'] as const;
export type CardSize = (typeof CARD_SIZES)[number];
export interface PromoCard {
	heading: string;
	line: string;
	look: CardLook;
	size: CardSize;
	logo: boolean;
	qr: boolean;
}

/** What makes the codes, which stays as it was made: they may be printed already. */
export type PromoMake =
	| {
			kind: 'separate';
			/** What each starts with; '' for nothing. */
			start: string;
			length: (typeof PROMO_LENGTHS)[number];
			count: number;
	  }
	| { kind: 'shared'; word: string };

/** Everything about a code, or a batch of them. */
export interface PromoSettings {
	/** Only admins see it. */
	name: string;
	make: PromoMake;
	gives: Reward[];
	/** They get one of the rewards, whichever they pick, rather than all. */
	choose: boolean;
	/** How often each of the separate codes works; null for no limit. */
	uses: number | null;
	who: PromoWho;
	/** With `who` 'group': whose members. */
	group?: { code: string; name: string };
	/** From this moment, and until this one; null for no end. */
	from: number;
	until: number | null;
	/** How many people can use it in all; null for no limit. */
	people: number | null;
	perPerson: number;
	adult: boolean;
	/** The admins are emailed once nobody can use it any more. */
	tell: boolean;
	words: PromoWords;
	card: PromoCard;
}

const whole = (raw: unknown, min: number, max: number): number | undefined =>
	typeof raw === 'number' && Number.isInteger(raw) && raw >= min && raw <= max ? raw : undefined;
const MAX_PEOPLE = 1_000_000;
/** A number up to a million, null for no limit, or undefined for neither. */
const limit = (raw: unknown): number | null | undefined =>
	raw === null ? null : whole(raw, 1, MAX_PEOPLE);

function readMake(raw: unknown): PromoMake | undefined {
	if (!isObject(raw)) return undefined;
	if (raw.kind === 'shared') {
		const word = typeof raw.word === 'string' ? bareCode(raw.word) : '';
		const { min, max } = PROMO_WORD;
		return /^[A-Z0-9]+$/.test(word) && word.length >= min && word.length <= max
			? { kind: 'shared', word }
			: undefined;
	}
	const start = typeof raw.start === 'string' ? bareCode(raw.start) : '';
	const length = PROMO_LENGTHS.find((each) => each === raw.length);
	const count = whole(raw.count, 1, MAX_PROMO_CODES);
	if (raw.kind !== 'separate' || !length || !count) return undefined;
	return /^[A-Z0-9]*$/.test(start) && start.length <= MAX_PROMO_START
		? { kind: 'separate', start, length, count }
		: undefined;
}

/** A path in the app, such as `/groups`; undefined for anything a link could leave the app by. */
export function readAppPath(raw: unknown): string | undefined {
	const path = plainText(raw, 200);
	return path !== undefined && /^\/(?![/\\])[\w\-/#=?&.]*$/.test(path) ? path : undefined;
}

function readWords(raw: unknown): PromoWords | undefined {
	if (!isObject(raw)) return undefined;
	const heading = plainText(raw.heading, MAX_PROMO_HEADING);
	const button = plainText(raw.button, MAX_PROMO_BUTTON);
	const doneHeading = plainText(raw.doneHeading, MAX_PROMO_HEADING);
	const message = plainText(raw.message, MAX_PROMO_MESSAGE);
	const doneMessage = plainText(raw.doneMessage, MAX_PROMO_MESSAGE);
	const link = plainText(raw.link, MAX_PROMO_BUTTON);
	const path = link ? readAppPath(raw.path) : '';
	if (!heading || !button || !doneHeading || path === undefined) return undefined;
	if (message === undefined || doneMessage === undefined || link === undefined) return undefined;
	return { heading, message, button, doneHeading, doneMessage, link, path };
}

function readCard(raw: unknown): PromoCard | undefined {
	if (!isObject(raw)) return undefined;
	const heading = plainText(raw.heading, MAX_PROMO_HEADING);
	const line = plainText(raw.line, MAX_PROMO_HEADING);
	const look = CARD_LOOKS.find((each) => each === raw.look);
	const size = CARD_SIZES.find((each) => each === raw.size);
	if (heading === undefined || line === undefined || !look || !size) return undefined;
	return { heading, line, look, size, logo: raw.logo === true, qr: raw.qr === true };
}

/** An admin's settings, checked; undefined when any of them is wrong. */
export function readPromoSettings(raw: unknown): PromoSettings | undefined {
	if (!isObject(raw)) return undefined;
	const name = plainText(raw.name, 60);
	const make = readMake(raw.make);
	const gives = readRewards(raw.gives);
	const uses = limit(raw.uses);
	const people = limit(raw.people);
	const perPerson = whole(raw.perPerson, 1, 100);
	const who = PROMO_WHO.find((each) => each === raw.who);
	const code = isObject(raw.group) ? normaliseGroupCode(raw.group.code) : undefined;
	const from = whole(raw.from, 0, Number.MAX_SAFE_INTEGER);
	const until = raw.until === null ? null : whole(raw.until, 0, Number.MAX_SAFE_INTEGER);
	const words = readWords(raw.words);
	const card = readCard(raw.card);
	if (!name || !make || !gives || !who || !perPerson || !words || !card) return undefined;
	if (uses === undefined || people === undefined) return undefined;
	if (from === undefined || until === undefined || (until !== null && until <= from))
		return undefined;
	if (who === 'group' && !code) return undefined;
	return {
		name,
		make,
		gives,
		choose: raw.choose === true && gives.length > 1,
		uses: make.kind === 'shared' ? null : uses,
		who,
		...(who === 'group' && code && { group: { code, name: '' } }),
		from,
		until,
		people,
		perPerson,
		adult: raw.adult === true,
		tell: raw.tell === true,
		words,
		card
	};
}

/** How often a code was used, and by how many people. */
export interface PromoCount {
	used: number;
	people: number;
}

/** How many uses there are in all; null for no limit. */
export function usesInAll({
	make,
	uses,
	people,
	perPerson
}: Pick<PromoSettings, 'make' | 'uses' | 'people' | 'perPerson'>): number | null {
	const byCode = make.kind === 'separate' && uses !== null ? make.count * uses : null;
	const byPeople = people === null ? null : people * perPerson;
	return byCode === null ? byPeople : byPeople === null ? byCode : Math.min(byCode, byPeople);
}

export type PromoState = 'on' | 'off' | 'not-yet' | 'ended' | 'used-up';

export function promoState(
	settings: PromoSettings,
	on: boolean,
	{ used }: PromoCount,
	now: number
): PromoState {
	const most = usesInAll(settings);
	if (settings.until !== null && now >= settings.until) return 'ended';
	if (most !== null && used >= most) return 'used-up';
	if (!on) return 'off';
	return now < settings.from ? 'not-yet' : 'on';
}

/** Why someone can't use a code. */
export const PROMO_REFUSALS = [
	'unknown',
	'off',
	'not-yet',
	'ended',
	'used-up',
	/** This person used it as often as they may. */
	'yours',
	'age',
	/** For accounts made since the code started. */
	'new',
	/** For people who never had Pro. */
	'had-pro',
	'group',
	/** They have Pro now, and the code isn't for people who do. */
	'pro',
	'suspended',
	/** Too many wrong codes. */
	'slow',
	/** They have yet to pick one of the rewards. */
	'choose'
] as const;
export type PromoRefusal = (typeof PROMO_REFUSALS)[number];

/** What someone got: a result for each reward, null for one they didn't pick. */
export interface PromoUsed {
	/** As they were when they used it. */
	rewards: ShownReward[];
	results: (RewardResult | null)[];
}

/** What a code gives, for whoever typed it. */
export interface PromoLook {
	/** Absent for a code that doesn't exist. */
	gift?: {
		words: PromoWords;
		rewards: ShownReward[];
		choose: boolean;
		/** With `refusal` 'not-yet'. */
		from: number;
	};
	refusal?: PromoRefusal;
	/** They used it before: what they got, to show, or to try again when a result says so. */
	mine?: PromoUsed;
}
/** The body of a 409. */
export interface PromoRefused {
	refusal: PromoRefusal;
}

/** What an admin asks. Each but `one` is answered with `AdminPromos`. */
export type PromoAsk =
	| { ask: 'list' }
	| { ask: 'one'; id: string }
	| { ask: 'make'; settings: PromoSettings }
	/** Its `make` stays as it was. */
	| { ask: 'change'; id: string; settings: PromoSettings }
	| { ask: 'switch'; id: string; on: boolean }
	/** A reward for an admin to hand over was, or wasn't after all. */
	| { ask: 'given'; id: string; use: string; reward: number; given: boolean };

export interface PromoSummary extends PromoCount {
	id: string;
	settings: PromoSettings;
	on: boolean;
	madeAt: number;
}
export interface AdminPromos {
	promos: PromoSummary[];
	/** With `make`: the new one. */
	made?: string;
}
/** One use of a code. */
export interface PromoUse {
	id: string;
	/** Their account; null once it is deleted. */
	account: { id: string; username: string | null } | null;
	at: number;
	/** Each `collect` reward's number in the code's rewards, and whether it was handed over. */
	collect: { reward: number; text: string; given: boolean }[];
}
export interface PromoDetails extends PromoSummary {
	/** Every code, with how often it was used. */
	codes: { code: string; used: number }[];
	/** The newest `MAX_SHOWN_USES`. */
	uses: PromoUse[];
}
export const MAX_SHOWN_USES = 200;
/** Why a code couldn't be made or changed, with a 409. */
export type PromoMakeRefusal = 'taken' | 'group' | 'game' | 'item';
