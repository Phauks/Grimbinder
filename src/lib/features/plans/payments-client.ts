/** Calls to the payments API (`worker/payments/routes.ts`) for the signed-in account. */
import {
	CANCEL_API,
	CHECKOUT_API,
	COVER_FEES_API,
	CREDITS_API,
	CREDITS_NAME_API,
	CREDITS_PICTURE_API,
	GIFT_REFUND_API,
	GIFT_SEND_API,
	GIFTS_API,
	MANAGE_API,
	OPEN_GIFT_API,
	OPEN_GIFT_USE_API,
	PAYMENTS_API,
	REFUND_API,
	SHARED_API,
	SHARED_LEAVE_API,
	SUPPORT_API,
	type CreditsShown,
	type CreditsNameStatus,
	type GiftsStatus,
	type GiveAsk,
	type OpenGiftLook,
	type PaymentsPage,
	type PaymentsRefund,
	type PaymentsStatus
} from '#lib/core/payments/payments-api.ts';
import type { PlanOffer } from '#lib/core/payments/payment-provider.ts';
import { AccountApiError, call } from '#lib/features/account/account-api.ts';
import { withIdentity } from '#lib/features/account/identity.svelte.ts';
import { intl } from '#lib/i18n/locale.svelte.ts';

/** Undefined for the answer that `status` stands for; any other failure is thrown. */
async function unless<T>(status: number, asked: Promise<T>): Promise<T | undefined> {
	try {
		return await asked;
	} catch (e) {
		if (e instanceof AccountApiError && e.status === status) return undefined;
		throw e;
	}
}

export const payments = {
	/** Undefined while payments are off. */
	status: () => unless(404, call<PaymentsStatus>(PAYMENTS_API)),
	checkout: (plan: string, coversFees: boolean) =>
		call<PaymentsPage>(CHECKOUT_API, 'POST', { plan, coversFees }),
	/** Starts the free trial, which `plan` is paid for after. */
	startTrial: (plan: string) =>
		call<PaymentsPage>(CHECKOUT_API, 'POST', { plan, coversFees: false, trial: true }),
	coverFees: (coversFees: boolean) => call<PaymentsStatus>(COVER_FEES_API, 'POST', { coversFees }),
	stopRenewing: () => call<PaymentsStatus>(CANCEL_API, 'POST'),
	refund: () => call<PaymentsRefund>(REFUND_API),
	/** Undefined when `back` is no longer what comes back, with nothing done. */
	refundAndEnd: (back: number) => unless(409, call<PaymentsStatus>(REFUND_API, 'POST', { back })),
	/** Undefined while payments are off. */
	gifts: () => unless(404, call<GiftsStatus>(GIFTS_API)),
	/** Starts the payment for a gift. */
	give: (ask: GiveAsk) => call<PaymentsPage>(GIFTS_API, 'POST', { ...ask }),
	/** Emails a gift nobody has used yet again. */
	sendGift: (id: string) => call<GiftsStatus>(GIFT_SEND_API, 'POST', { id }),
	/** What the gift behind a link is; undefined while payments are off. */
	openGift: (gift: string) => unless(404, call<OpenGiftLook>(OPEN_GIFT_API, 'POST', { gift })),
	useGift: (gift: string) => call<OpenGiftLook>(OPEN_GIFT_USE_API, 'POST', { gift }),
	/** Starts a payment that supports the app once, in cents. */
	support: (amount: number) => call<PaymentsPage>(SUPPORT_API, 'POST', { amount }),
	/** The names Supporters show on the Credits page; undefined while payments are off. */
	credits: () => unless(404, call<CreditsShown>(CREDITS_API)),
	/** The account's own name there; undefined while payments are off. */
	creditsName: () => unless(404, call<CreditsNameStatus>(CREDITS_NAME_API)),
	/** Shows this name there, or none with null. */
	setCreditsName: (name: string | null) =>
		call<CreditsNameStatus>(CREDITS_NAME_API, 'POST', { name }),
	setCreditsPicture: (on: boolean) => call<CreditsNameStatus>(CREDITS_PICTURE_API, 'POST', { on }),
	refundGift: (id: string) => call<GiftsStatus>(GIFT_REFUND_API, 'POST', { id }),
	/** Puts a friend on the plan the account shares, or takes them off it. */
	share: (id: string, on: boolean) => call<PaymentsStatus>(SHARED_API, 'POST', { id, on }),
	/** Leaves a friend's plan. */
	leaveShared: () => call<PaymentsStatus>(SHARED_LEAVE_API, 'POST'),
	/** Asks first who is there, since the page shows cards and receipts. */
	manage: () => withIdentity(() => call<PaymentsPage>(MANAGE_API, 'POST'))
};

/** The same, with no cents on a whole amount, such as "$25". */
export const wholeMoney = (cents: number, currency: string): string =>
	intl.number(cents / 100, {
		style: 'currency',
		currency,
		minimumFractionDigits: cents % 100 ? 2 : 0
	});

/** What `offer` costs each time, before any tax. */
export const priceOf = ({ amount, covering }: PlanOffer, coversFees: boolean): number =>
	coversFees && covering ? covering.total : amount;

/** An amount in the currency's smallest unit (cents), such as "$5.70". */
export const money = (cents: number, currency: string): string =>
	intl.number(cents / 100, { style: 'currency', currency });
