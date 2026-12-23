/**
 * Workshop items people pay for once (Trevor, 2026-12-23: "creators could charge for the game.
 * Don't allow charging yet, but let's have it working"). The creator is the seller: the money
 * goes straight to their own account at the payment company, which takes its fee, and our share
 * comes off as it does. Off on every site until the Worker's `WORKSHOP_SALES` is set
 * (worker/payments/sales.ts); nothing about prices shows until then.
 */
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import type { SharedKind } from '#lib/core/modes/shared-kinds.ts';
import type { PaymentFees } from './covered-fees.ts';
import { isTestProvider } from './payment-provider.ts';
import { FULL_REFUND_DAYS } from './refunds.ts';

/** Every price is in this currency; the buyer's bank changes it. */
export const SALE_CURRENCY = 'USD';

/** The prices a creator picks from, in cents. */
export const ITEM_PRICES: readonly number[] = [
	100, 200, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2000, 2500, 3000
];

/** Our part of each sale, before the payment company's fee. Waits on Trevor's pick. */
export const OUR_SHARE = 0.1;

/** `value` as a price: null for free, undefined for anything not offered. */
export function readPrice(value: unknown): number | null | undefined {
	return value === null ? null : ITEM_PRICES.find((price) => price === value);
}

/** What a sale is made of, in cents: `amount - fee - ours = theirs`. */
export interface SaleSum {
	amount: number;
	/** What the payment company takes, for a card from its own country. */
	fee: number;
	ours: number;
	/** What the creator gets, before their own taxes. */
	theirs: number;
}

export const ourShare = (amount: number): number => Math.round(amount * OUR_SHARE);

export function saleSum(amount: number, { rate, fixed }: PaymentFees): SaleSum {
	const fee = Math.round(amount * rate) + fixed;
	const ours = ourShare(amount);
	return { amount, fee, ours, theirs: amount - fee - ours };
}

/**
 * Games whose owners don't let others sell what is made for them. Clocktower's says community
 * content "must be created and shared for free"
 * (bloodontheclocktower.com/pages/community-created-content-policy, read 2026-12-23).
 */
const FREE_GAMES: readonly string[] = [BOTC.id];

/**
 * Why an item may not have a price, or undefined when it may:
 * - `game`: the game it is for doesn't allow it.
 * - `script`: a script goes whole to every phone in the room, so one sale would give it to all.
 * - `connector`: what it lists is another site's, not its author's.
 */
export type FreeReason = 'game' | 'script' | 'connector';
export function mustBeFree(kind: SharedKind, game: string | undefined): FreeReason | undefined {
	if (game !== undefined && FREE_GAMES.includes(game)) return 'game';
	return kind === 'script' || kind === 'connector' ? kind : undefined;
}

/**
 * - `waiting`: the page to pay on was opened; nothing is paid.
 * - `paid`: the buyer has the item.
 * - `returned`: the money went back, or is disputed at the buyer's bank; they no longer have it.
 */
export type SaleState = 'waiting' | 'paid' | 'returned';

/** Whether a sale made through `provider` counts for an item priced through `pricedBy`. */
export const saleCounts = (provider: string, pricedBy: string): boolean =>
	// Every preview shares the Workshop, so pretend money buys only what was priced with it.
	provider === pricedBy || (!isTestProvider(provider) && !isTestProvider(pricedBy));

const DAY_MS = 24 * 60 * 60 * 1000;

/** Until when all the money comes back for the asking, as for a plan (refunds.ts). */
export const saleRefundUntil = (paidAt: number): number =>
	// The day it was paid doesn't count, and the last one counts to its end in every time zone.
	paidAt + (FULL_REFUND_DAYS + 1) * DAY_MS;

/** A purchase, as its buyer sees it. */
export interface Purchase {
	paid: number;
	currency: string;
	paidAt: number;
	refundUntil: number;
}

/**
 * - `none`: not started.
 * - `checking`: the payment company wants more from them, or is still looking.
 * - `ready`: they can be paid.
 */
export type SellerState = 'none' | 'checking' | 'ready';

/** What an item's page says about its price; left out for a free item while sales are off. */
export interface ItemSales {
	/** The ids of it, and of what it needs, that this reader has to buy before downloading. */
	toBuy: string[];
	/** It can be bought here now: sales are on, and its owner can be paid. */
	open: boolean;
	/** The reader's own purchase of it, while it stands. */
	bought?: Purchase;
	/** The reader manages it and sales are on: whether its owner can be paid, and the fees. */
	manage?: SellerInfo;
}

/** What a creator needs to know to set a price. */
export interface SellerInfo {
	seller: SellerState;
	/** What the payment company takes, for the sum a creator sees. */
	fees: PaymentFees;
}

/** The end of an item page's address after its payment page, so the page looks again. */
export const BOUGHT_HASH = '#bought';
/** The payment company's page, to send the browser to. */
export interface SalesPage {
	url: string;
}
/** `POST`: the page where a creator says who they are and where the money goes; answers `SalesPage`. */
export const SELLER_API = '/api/workshop/seller';
/** `POST` `<this>/<provider id>`: where a provider sends its notices about sales. */
export const SALES_NOTICES_API = '/api/workshop/sales/notices/';
