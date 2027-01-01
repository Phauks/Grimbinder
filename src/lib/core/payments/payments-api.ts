/** The payments API shared by the app and the Worker (worker/payments/routes.ts). */
import type { PlanMark } from '../profile/plan-mark.ts';
import type { GiftWay } from './open-gifts.ts';
import type { PlanOffer, SubscriptionState } from './payment-provider.ts';
import type { RefundQuote } from './refunds.ts';
import type { TrialOffer } from './trials.ts';

/** `GET`: the signed-in account's `PaymentsStatus`. The whole API is 404 while payments are off. */
export const PAYMENTS_API = '/api/payments';
/**
 * `POST` `{ plan, coversFees?, trial? }`: starts a purchase, or with `trial` the free trial that
 * turns into it; answers `PaymentsPage`.
 */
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
/**
 * Pro for someone else (gifts.ts). `GET`: what can be bought and what the account bought, as
 * `GiftsStatus`. `POST` `GiveAsk`: starts the payment; answers `PaymentsPage`.
 */
export const GIFTS_API = `${PAYMENTS_API}/gifts`;
/**
 * `POST` `{ amount }`, in cents: supports the app once (support.ts), a gift to the account itself;
 * answers `PaymentsPage`.
 */
export const SUPPORT_API = `${GIFTS_API}/support`;
/**
 * Who the Credits page shows. `GET`: all of them, as `CreditsShown`, for anyone.
 */
export const CREDITS_API = `${PAYMENTS_API}/credits`;
/**
 * The account's own name there. `GET` and `POST` `{ name }`, null to take it off, answer
 * `CreditsNameStatus`.
 */
export const CREDITS_NAME_API = `${CREDITS_API}/name`;
/**
 * The account's profile picture on that page. `POST` `{ on }` turns it on or off and answers
 * `CreditsNameStatus`. `GET` `/<key>/<rev>` is a picture that is on, for anyone; its key says
 * nothing about whose it is.
 */
export const CREDITS_PICTURE_API = `${CREDITS_API}/picture`;
/** `POST` `{ id }`: gives all of a gift's payment back and ends it; 409 once it is too late. */
export const GIFT_REFUND_API = `${GIFTS_API}/refund`;
/** `POST` `{ id }`: emails a gift nobody has used yet again; answers `GiftsStatus`. */
export const GIFT_SEND_API = `${GIFTS_API}/send`;
/**
 * A gift behind a link (open-gifts.ts). `POST` `{ gift }`, the secret in its link: what it is, as
 * `OpenGiftLook`, for anyone who has the link.
 */
export const OPEN_GIFT_API = `${PAYMENTS_API}/open-gift`;
/** `POST` `{ gift }`: the signed-in account uses it; answers `OpenGiftLook`. */
export const OPEN_GIFT_USE_API = `${OPEN_GIFT_API}/use`;
/**
 * `POST` `{ id, on }`: puts a friend on the plan the account shares (shared-plan.ts), or takes
 * them off it; answers `PaymentsStatus`.
 */
export const SHARED_API = `${PAYMENTS_API}/shared`;
/** `POST`: leaves the plan a friend shares; answers `PaymentsStatus`. */
export const SHARED_LEAVE_API = `${SHARED_API}/leave`;
/** `POST` `<this>/<provider id>`: where a provider sends its notices. */
export const NOTICES_API = `${PAYMENTS_API}/notices/`;

/** Ends the address someone comes back to once they have paid. */
export const PAID_HASH = '#paid';
/** The same after paying for a gift. */
export const GAVE_HASH = '#gave';
/** The same after paying for one as a link, before our own id for it. */
export const GAVE_LINK_HASH = `${GAVE_HASH}-link/`;
/** The same after supporting the app once. */
export const THANKS_HASH = '#thanks';
/** Ends the address in an email that opens "Cancel" on the Account page. */
export const CANCEL_HASH = '#cancel-plan';

export interface PaymentsStatus {
	/** The account has the paid tier now. */
	subscribed: boolean;
	/**
	 * The plans on sale now, with the sum behind covering the fees where that is offered; none
	 * while new purchases are off.
	 */
	plans: readonly PlanOffer[];
	/** Whether they can have the free trial; missing where there are none. */
	trial?: TrialOffer;
	/** The plan it pays for that others share; missing when it has none. */
	shared?: {
		/** How many friends can be on it. */
		places: number;
		/** Those who are; '' for one with no username. */
		people: readonly { id: string; username: string }[];
	};
	/** The newest subscription, for the account's page. */
	subscription: {
		plan: string;
		state: SubscriptionState;
		paidUntil: number;
		/** Nothing is paid for it yet (`FoundSubscription.trial`). */
		trial: boolean;
		cancels: boolean;
		/** It covers the payment fees too. */
		coversFees: boolean;
		/** Its provider has a page for the card and receipts. */
		manageable: boolean;
	} | null;
}

export interface GiftsStatus {
	/** The plans as gifts, each paid once; none while new purchases are off. */
	plans: readonly PlanOffer[];
	/** What the account paid for once, for friends or to support the app, the newest first. */
	given: readonly {
		id: string;
		/** The friend's username; '' when the account is gone or has none. */
		to: string;
		/** It supported the app, and the Pro is the account's own; `to` is ''. */
		support?: true;
		months: number;
		paidAt: number;
		/** In the currency's smallest unit (cents). */
		paid: number;
		currency: string;
		/** All of it went back, so the gift ended. */
		refunded: boolean;
		/** What comes back if they ask now; missing once it is the friend's to keep. */
		back?: number;
		/** Missing on a gift to a friend in the app. With it, `to` is who used it. */
		open?: ShownOpenGift;
	}[];
}

export interface ShownOpenGift {
	way: Exclude<GiftWay, 'friend'>;
	/** Our own id for it, as `GAVE_LINK_HASH` has it. */
	order: string;
	/** The address it goes to, until we delete that, or the buyer's note of who a link is for. */
	for: string;
	used: boolean;
	/** What opens it, until it is used or paid back. */
	secret?: string;
	/** Its email couldn't be sent. */
	unsent?: true;
	/** Its email can go out again. */
	canSend?: true;
}

/** Buying Pro for someone: `to` is a friend's account id, or the address to email it to. */
export interface GiveAsk {
	way: GiftWay;
	to?: string;
	/** Who a link is for, which only the buyer sees. */
	for?: string;
	message?: string;
	plan: string;
	coversFees?: boolean;
}

export type OpenGiftLook =
	/** No such gift, or one that was paid back. */
	| { state: 'unknown' }
	/** Someone else used it. */
	| { state: 'used' }
	/** `yours` is one they bought themselves. */
	| {
			state: 'open' | 'yours';
			/** The username of who gave it; '' when they have none to show. */
			from: string;
			message: string;
			months: number;
	  }
	/** They used it: until when, or missing while it waits for their other Pro to end. */
	| { state: 'mine'; from: string; months: number; until?: number };

export interface CreditsShown {
	/** Supporters, from A to Z by the name each typed; `picture` is a link, when they show one. */
	supporters: readonly { name: string; picture?: string }[];
	/** Links to the pictures of Pro members who show theirs, without names, in no set order. */
	pro: readonly string[];
}

export interface CreditsNameStatus {
	/** Null while they show none. */
	name: string | null;
	/** They support the app now, so they can show one. */
	supports: boolean;
	/** The mark they may show by their name; absent without Pro. */
	mark?: PlanMark;
	/** Their picture is turned on for the Credits page. */
	picture: boolean;
	/** They support the app or have Pro now, so they can turn it on. */
	mayPicture: boolean;
}

export interface PaymentsRefund {
	/** Null when nothing was ever paid; the plan can still be ended with `back` 0. */
	refund: RefundQuote | null;
}

/** A page on the provider's own site to send the browser to. */
export interface PaymentsPage {
	url: string;
}
