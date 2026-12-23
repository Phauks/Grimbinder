/**
 * One-off sales from a creator to a buyer, behind a port of their own beside `PaymentProvider`,
 * whose promises hold here too: people pay on the provider's page, a notice only says "look
 * again", and what a sale is worth always comes from `find`.
 *
 * The seller is the creator, never us: the payment lands in their account at the provider, which
 * takes its fees, refunds and disputes from it, and passes our share on.
 */
import type { PaymentFees } from './covered-fees.ts';
import type { SaleState, SellerState } from './sales.ts';

export interface SaleOrder {
	/** The seller's own id at the provider. */
	sellerId: string;
	/** What the buyer sees they pay for. */
	name: string;
	/** In cents of `SALE_CURRENCY`. */
	amount: number;
	/** Our part of it, in cents. */
	share: number;
	/** Where the provider sends the buyer afterwards, paid or not. */
	returnTo: string;
}

/** A sale as its provider has it now. */
export interface FoundSale {
	state: SaleState;
	/** When it was paid; undefined while it isn't. */
	paidAt: number | undefined;
	/** All that was paid, sales tax included, in cents. */
	paid: number;
	currency: string;
	/** The provider's id of the payment, which later notices about it name. */
	paymentId: string | undefined;
}

/** What a provider's message about sales turned out to be. */
export type SaleNotice =
	/** Not signed by the provider: refused. */
	| { genuine: false }
	/** Signed; the ids are of what to look at again, missing when it is about something else. */
	| { genuine: true; saleId?: string; paymentId?: string; sellerId?: string };

export interface SalesProvider {
	/** Kept with each sale and price; ends in `-test` when no real money moves. */
	readonly id: string;
	readonly fees: PaymentFees;
	/** Opens an account at the provider for one of ours; its id there. */
	addSeller(accountId: string): Promise<string>;
	/** The page where the seller says who they are and where the money goes, or sees their sales. */
	sellerPage(sellerId: string, returnTo: string): Promise<string>;
	seller(sellerId: string): Promise<SellerState>;
	/** Starts a purchase: its id, and the page to pay on. */
	checkout(order: SaleOrder): Promise<{ id: string; url: string }>;
	/** The sale as it is now; undefined when the provider has none by that id. */
	find(saleId: string, sellerId: string): Promise<FoundSale | undefined>;
	/** Sends all of a payment back, our share too. Done already is fine. */
	refund(paymentId: string, sellerId: string): Promise<void>;
	/** Checks a message sent to us, from its headers and its body exactly as it arrived. */
	readNotice(headers: Headers, body: string, now: number): Promise<SaleNotice>;
}
