/**
 * Who made what (Trevor, 2026-12-26: "we need a verbose system for accredation"): one credit
 * names a person, what they did and, if they have one, their page. A part can have several. They
 * are plain text, shown as written and never read as HTML.
 */
import { plainText } from '../workshop/plain-text.ts';
import { outsideLink } from '../text/outside-link.ts';
import { isObject } from './validate.ts';

/** What someone did, in the order credits are listed. */
export const CREDIT_WORKS = [
	'design',
	'rules',
	'flavour',
	'almanac',
	'art',
	'sounds',
	'translation',
	'testing',
	'other'
] as const;
export type CreditWork = (typeof CREDIT_WORKS)[number];

export interface Credit {
	/** The person, as they want to be named. */
	name: string;
	/** Their page: https only. */
	link?: string;
	work: CreditWork;
	/** More about what they did (Spanish, for a translation); `other` always says. */
	detail?: string;
}

export const MAX_CREDIT_NAME = 120;
export const MAX_CREDIT_DETAIL = 60;
export const MAX_CREDIT_LINK = 500;
/** The most credits one part may have. */
export const MAX_CREDITS = 20;

const isWork = (value: unknown): value is CreditWork =>
	(CREDIT_WORKS as readonly unknown[]).includes(value);

/** `value` as the address of a person's page; undefined when it isn't an https one. */
export function creditLink(value: unknown): string | undefined {
	const link = outsideLink(value)?.href;
	return link !== undefined && link.length <= MAX_CREDIT_LINK ? link : undefined;
}

/** One credit, checked; undefined when any part of it is wrong. */
export function readOneCredit(value: unknown): Credit | undefined {
	if (!isObject(value) || !isWork(value.work)) return undefined;
	const name = plainText(value.name, MAX_CREDIT_NAME);
	const detail = value.detail === undefined ? '' : plainText(value.detail, MAX_CREDIT_DETAIL);
	if (!name || detail === undefined || (value.work === 'other' && !detail)) return undefined;
	const link = value.link === undefined ? undefined : creditLink(value.link);
	if (value.link !== undefined && !link) return undefined;
	return { name, ...(link ? { link } : {}), work: value.work, ...(detail ? { detail } : {}) };
}

/** Whether two credits say the same person did the same thing. */
export const sameCredit = (a: Credit, b: Credit): boolean =>
	a.name === b.name && a.work === b.work && a.detail === b.detail;

/** `list` with each credit once. */
const once = (list: readonly Credit[]): Credit[] =>
	list.filter((credit, i) => list.findIndex((other) => sameCredit(other, credit)) === i);

/** A part's credits, checked; undefined when one is wrong or there are too many. */
export function readCredits(value: unknown): Credit[] | undefined {
	if (!Array.isArray(value) || value.length > MAX_CREDITS) return undefined;
	const list = value.map(readOneCredit);
	return list.every((credit) => credit !== undefined) ? once(list) : undefined;
}

/** The credits a file someone wrote holds: the ones that read, and no others. */
export function creditsInFile(value: unknown): Credit[] {
	if (!Array.isArray(value)) return [];
	return once(value.slice(0, MAX_CREDITS).flatMap((raw) => readOneCredit(raw) ?? []));
}
