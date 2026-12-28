/**
 * Giving more than Pro costs (plan M196; Trevor, 2026-12-24: "a general sponsorship or donate
 * area so we can get bigger money from people who want to support", which "should not get more
 * than a max tier"). Every amount gets the same: Pro, and if they want them a mark by their name
 * and their name on the Credits page. More money never adds more.
 */
import { PRO_MONTH } from './plans.ts';

/**
 * Whether everyone sees the Support page. Only admins do until it takes payments and everything
 * it promises works.
 *
 * Owed before it opens (privacy read of the Credits pictures, 2026-12-28):
 * - a Report on every Credits page picture, beside a name or not, that works without an account;
 * - the privacy page's words for Credits names and pictures, and the age requirements row;
 * - keeping the public list for about a minute: each visit reads up to 140 accounts.
 */
export const SUPPORT_OPEN: boolean = false;

/** The amounts offered, monthly or one time, in cents. */
export const SUPPORT_AMOUNTS = [1000, 2500, 5000] as const;

/** Our name for the plan that gives this much each month, in cents: `support-25`. */
export const supportPlan = (cents: number): string => `${SUPPORT_NAME}${cents / 100}`;
const SUPPORT_NAME = 'support-';

/** Sold on the Support page alone: never among the plans, as a gift or with a free trial. */
export const isSupport = (plan: string): boolean => plan.startsWith(SUPPORT_NAME);

/** The least a one-time amount of one's own can be, in cents: a month of Pro. */
export const SUPPORT_LEAST: number = PRO_MONTH.amount;

/** The most months of Pro one one-time amount gives. */
export const SUPPORT_MOST_MONTHS = 12;

/**
 * The most, in cents: a year of Pro, as with a gift to a friend (Trevor, 2026-12-25: "at most
 * gifting a year at a time").
 */
export const SUPPORT_MOST: number = SUPPORT_MOST_MONTHS * PRO_MONTH.amount;

/** Whether someone can give `cents` once: a whole amount that is neither too little nor too much. */
export const canSupportWith = (cents: unknown): cents is number =>
	typeof cents === 'number' && cents % 100 === 0 && cents >= SUPPORT_LEAST && cents <= SUPPORT_MOST;

/** The months of Pro a one-time amount gives: one for each month's price in it, up to a year. */
export const supportMonths = (cents: number): number =>
	Math.min(SUPPORT_MOST_MONTHS, Math.floor(cents / PRO_MONTH.amount));

/** The longest name a Supporter can put on the Credits page. */
export const MAX_CREDITS_NAME = 40;

/** A name for the Credits page: one line, cut to length; null when nothing is left. */
export function creditsName(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	// Control characters and those that turn text round go, so a name can't change its neighbours.
	const line = raw
		.replace(/\s+/g, ' ')
		.replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, '');
	return Array.from(line.trim()).slice(0, MAX_CREDITS_NAME).join('').trim() || null;
}
