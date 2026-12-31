/**
 * Pro bought for someone who may have no account yet (plan M230; Trevor, 2026-12-29: "buying pro
 * and giving to a friend, but it gets emailed to them"; 2026-12-31, picked "A: choose who, then
 * pay"): it is paid for, then waits behind a link for whoever uses it first. We email the link, or
 * the buyer sends or prints it. It is a set time of Pro and never an amount of money, and an
 * unused one has no last day.
 */
import type { FoundGift } from './gifts.ts';

/** Stands for whoever uses the link as the one a gift is for. No account id has a `@`. */
export const OPEN_GIFT = '@open';

export const GIFT_WAYS = ['friend', 'email', 'link'] as const;
export type GiftWay = (typeof GIFT_WAYS)[number];

export const GIFT_MESSAGE_MAX = 200;
/** The buyer's own note of who a link is for. */
export const GIFT_FOR_MAX = 40;
/** How often one gift's email goes out, the first time included. */
export const GIFT_SENDS_MAX = 3;

/** An address in a message would be a link in most mail apps, to anywhere. */
const LINK = /:\/\/|\bwww\.|[\p{L}\p{N}-]\.\p{L}{2,}/u;
export const hasLink = (message: string): boolean => LINK.test(message);

/** Text as it is kept; undefined when it isn't text or is too long. */
export function readGiftText(value: unknown, max: number): string | undefined {
	if (value === undefined) return '';
	if (typeof value !== 'string') return undefined;
	const text = value.trim();
	return text.length <= max ? text : undefined;
}

const GIFT_PATH = '/your-gift';
/** What opens a gift. Its secret is after the `#`, so it never reaches a server's log. */
export const giftLink = (origin: string, secret: string): string =>
	`${origin}${GIFT_PATH}#${secret}`;

/** The gifts behind a link, for every account in one place. */
export interface OpenGifts {
	/** It is paid for, so its link works from now on. Safe to say twice. */
	paid(order: string, gift: Pick<FoundGift, 'id' | 'months'>): Promise<void>;
	/** Whether nobody has used it. */
	unused(order: string): Promise<boolean>;
	/** It was paid back: its link stops. Answers the account that had used it already. */
	end(order: string): Promise<string | undefined>;
}
