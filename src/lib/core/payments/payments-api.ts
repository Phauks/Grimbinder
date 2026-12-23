/** The payments API shared by the app and the Worker (worker/payments/routes.ts). */
import type { PlanOffer, SubscriptionState } from './payment-provider.ts';
import type { RefundQuote } from './refunds.ts';

/** `GET`: the signed-in account's `PaymentsStatus`. The whole API is 404 while payments are off. */
export const PAYMENTS_API = '/api/payments';
/** `POST` `{ plan, coversFees? }`: starts a purchase; answers `PaymentsPage`. */
export const CHECKOUT_API = `${PAYMENTS_API}/checkout`;
/**
 * `POST` `{ coversFees }`: starts or stops covering the payment fees from the next renewal;
 * answers `PaymentsStatus`.
 */
export const COVER_FEES_API = `${PAYMENTS_API}/cover-fees`;
/** `POST`: stops renewing at the end of the time paid for; answers `PaymentsStatus`. */
export const CANCEL_API = `${PAYMENTS_API}/cancel`;
/**
 * `GET`: what ending the plan now gives back, as `PaymentsRefund`. `POST` `{ back }`: gives that
 * back and ends it, answering `PaymentsStatus`; 409 when the amount is no longer `back`.
 */
export const REFUND_API = `${PAYMENTS_API}/refund`;
/** `POST`: the provider's page for the card and receipts; answers `PaymentsPage`. */
export const MANAGE_API = `${PAYMENTS_API}/manage`;
/** `POST` `<this>/<provider id>`: where a provider sends its notices. */
export const NOTICES_API = `${PAYMENTS_API}/notices/`;

/** Ends the address someone comes back to once they have paid. */
export const PAID_HASH = '#paid';

export interface PaymentsStatus {
	/** The account has the paid tier now. */
	subscribed: boolean;
	/**
	 * The plans on sale now, with the sum behind covering the fees where that is offered; none
	 * while new purchases are off.
	 */
	plans: readonly PlanOffer[];
	/** The newest subscription, for the account's page. */
	subscription: {
		plan: string;
		state: SubscriptionState;
		paidUntil: number;
		cancels: boolean;
		/** It covers the payment fees too. */
		coversFees: boolean;
		/** Its provider has a page for the card and receipts. */
		manageable: boolean;
	} | null;
}

export interface PaymentsRefund {
	/** Null when nothing was ever paid; the plan can still be ended with `back` 0. */
	refund: RefundQuote | null;
}

/** A page on the provider's own site to send the browser to. */
export interface PaymentsPage {
	url: string;
}
