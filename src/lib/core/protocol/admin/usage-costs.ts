/**
 * What an account's use of a month costs us, in US dollars, from Cloudflare's prices (looked up
 * 2026-12-27). Worked out when an admin looks, never stored. Running the rooms and accounts
 * themselves is too little to split by person.
 */
import { costOfGb, gbOf, PRICE_PER_GB } from '#lib/core/sync/voice-limits.ts';
import type { UsageNumbers, UsageRow } from './usage-protocol.ts';

/** A GB kept for a month, dearer from 2027-03-15 (developers.cloudflare.com/r2/pricing/). */
const storedPrice = (month: string) => (month >= '2027-03' ? 0.0185 : 0.015);
const FREE_STORED_GB = 10;
/** An email, 3,000 a month free (developers.cloudflare.com/email-service/platform/pricing/). */
const EMAIL_PRICE = 0.35 / 1000;
const FREE_EMAILS = 3000;
/** An answer from the Helper, about: 12 cost $0.0129 in December 2026. */
const HELPER_PRICE = 0.0011;

export const COST_PARTS = ['calls', 'files', 'recordings', 'helper', 'emails'] as const;
export type CostPart = (typeof COST_PARTS)[number];

/** Its own files and Workshop items, which share one space. */
export const keptBytes = ({ files = 0, items = 0 }: UsageNumbers): number => files + items;
export const allBytes = (numbers: UsageNumbers): number =>
	keptBytes(numbers) + (numbers.recordings ?? 0);

/** Each part at full price, before what is free each month: today the bill is almost always $0. */
export function costParts(numbers: UsageNumbers, month: string): Record<CostPart, number> {
	const stored = storedPrice(month);
	return {
		calls: gbOf(numbers.calls ?? 0) * PRICE_PER_GB,
		files: gbOf(keptBytes(numbers)) * stored,
		recordings: gbOf(numbers.recordings ?? 0) * stored,
		helper: (numbers.helper ?? 0) * HELPER_PRICE,
		emails: (numbers.emails ?? 0) * EMAIL_PRICE
	};
}

export const costOf = (numbers: UsageNumbers, month: string): number =>
	Object.values(costParts(numbers, month)).reduce((sum, part) => sum + part, 0);

const sum = (rows: readonly UsageRow[], of: (numbers: UsageNumbers) => number) =>
	rows.reduce((total, { numbers }) => total + of(numbers), 0);

/** The whole app's call data: Cloudflare's own figure, or what the rows hold without it. */
export const monthCallGb = (rows: readonly UsageRow[], callGb?: number): number =>
	callGb ?? gbOf(sum(rows, ({ calls = 0 }) => calls));

/** What the month costs once the free amounts, which everyone shares, are taken off. */
export function billOf(rows: readonly UsageRow[], month: string, callGb?: number): number {
	const storedGb = gbOf(sum(rows, allBytes));
	const emails = sum(rows, (numbers) => numbers.emails ?? 0);
	return (
		costOfGb(monthCallGb(rows, callGb)) +
		Math.max(0, storedGb - FREE_STORED_GB) * storedPrice(month) +
		Math.max(0, emails - FREE_EMAILS) * EMAIL_PRICE +
		sum(rows, (numbers) => costParts(numbers, month).helper)
	);
}
