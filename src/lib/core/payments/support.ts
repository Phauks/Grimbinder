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
 */
export const SUPPORT_OPEN: boolean = false;

/** The amounts offered, monthly or one time, in cents. */
export const SUPPORT_AMOUNTS = [1000, 2500, 5000] as const;

/** The least a one-time amount of one's own can be, in cents: a month of Pro. */
export const SUPPORT_LEAST: number = PRO_MONTH.amount;

/** The most months of Pro one one-time amount gives. */
export const SUPPORT_MOST_MONTHS = 12;

/** The months of Pro a one-time amount gives: one for each month's price in it, up to a year. */
export const supportMonths = (cents: number): number =>
	Math.min(SUPPORT_MOST_MONTHS, Math.floor(cents / PRO_MONTH.amount));
