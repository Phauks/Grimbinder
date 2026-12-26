/**
 * Pro bought for a friend (Trevor, 2026-12-24: "allow users to give memberships to other users",
 * for "their friends in the app"). It is one payment for a set time and never renews. While the
 * friend has Pro another way it waits, and starts when that ends. The buyer can have all of it
 * back for as long as any payment (refunds.ts); after that it is the friend's.
 */
import type { PaymentProvider } from './payment-provider.ts';
import { FULL_REFUND_DAYS } from './refunds.ts';
import { peopleOn } from './shared-plan.ts';
import { isSupport } from './support.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Stands for the account itself as the giver of a gift: it supported the app once (support.ts),
 * which gives it Pro in the same way. No account id has a `@`.
 */
export const OWN_SUPPORT = '@support';

/** Whether a plan can be bought for a friend: one for one person, and not to support the app. */
export const canGive = (plan: string): boolean => peopleOn(plan) === 1 && !isSupport(plan);

/** A gift as its provider has it now. */
export interface FoundGift {
	/** The provider's own id for the payment. */
	id: string;
	giverId: string;
	/** Our own id for what was ordered. Who it is for stays with us (`GiftStore.giftTo`). */
	order: string;
	/** How many months of Pro it is. */
	months: number;
	paidAt: number;
	/** All that was paid, sales tax included, in the currency's smallest unit (cents). */
	paid: number;
	/** Three letters, such as `USD`. */
	currency: string;
	/** How much of it went back already; all of it while a bank decides a dispute. */
	refunded: number;
}

/** A gift as kept with the account that paid for it. */
export interface KeptGift extends Omit<FoundGift, 'giverId' | 'order'> {
	/** The friend's account. */
	toId: string;
	/** `PaymentProvider.id`. */
	provider: string;
}

/** A gift for an account, as its own storage takes it in. */
export interface NewGift {
	id: string;
	giverId: string;
	months: number;
}

/** Where one account's gifts are kept. */
export interface GiftStore {
	/** Takes a gift in, once however often it is sent. False when the account doesn't exist. */
	receiveGift(gift: NewGift): Promise<boolean>;
	/** A gift that was paid back ends now, or never starts. */
	endGift(id: string): Promise<void>;
	/** Who the gift it paid for is for; undefined when this account never ordered it. */
	giftTo(id: string, order: string): Promise<string | undefined>;
	/** Those it paid for, the newest first. */
	giftsGiven(): Promise<KeptGift[]>;
	keepGiftGiven(gift: KeptGift, order: string): Promise<void>;
}

/** Whether the account that made `order` was deleted before it was paid. */
export type LeftOver = (order: string) => Promise<boolean>;

/** Whether all of it went back, so nothing is left to give. */
export const paidBack = ({ paid, refunded }: Pick<FoundGift, 'paid' | 'refunded'>): boolean =>
	refunded >= paid;

/** Whether the giver can still have it back: the day it was paid doesn't count. */
export const canTakeBack = (
	gift: Pick<FoundGift, 'paid' | 'refunded' | 'paidAt'>,
	now: number
): boolean => !paidBack(gift) && now < gift.paidAt + (FULL_REFUND_DAYS + 1) * DAY_MS;

/**
 * Brings both accounts in line with what the provider has for the gift `id` now. Safe to run
 * again: a notice comes late, twice or after the refund it is about.
 */
export async function settleGift(
	provider: PaymentProvider,
	id: string,
	storeOf: (accountId: string) => GiftStore,
	leftOver: LeftOver
): Promise<KeptGift | undefined> {
	const found = await provider.findGift(id);
	if (!found) return undefined;
	const { giverId, order, ...payment } = found;
	const giver = storeOf(giverId);
	const toId = await giver.giftTo(id, order);
	if (toId === undefined) {
		// The buyer's account is gone, and with it who this was for. The friend has it already,
		// unless the account went while its payment page was still open.
		if (!paidBack(found) && (await leftOver(order))) {
			await provider.refund(found, found.paid - found.refunded);
		}
		return undefined;
	}
	const gift: KeptGift = { ...payment, toId, provider: provider.id };
	const from = toId === giverId ? OWN_SUPPORT : giverId;
	if (paidBack(gift)) {
		await storeOf(toId).endGift(id);
	} else if (!(await storeOf(toId).receiveGift({ id, giverId: from, months: gift.months }))) {
		if ((await giver.giftsGiven()).some((each) => each.id === id)) return gift;
		// Paid for after the friend's account was deleted: nobody could ever use it.
		await provider.refund(found, found.paid - found.refunded);
		gift.refunded = gift.paid;
	}
	await giver.keepGiftGiven(gift, order);
	return gift;
}

/** Gives all of it back and ends it. False, with nothing done, once it is the friend's to keep. */
export async function takeBackGift(
	provider: PaymentProvider,
	id: string,
	giverId: string,
	storeOf: (accountId: string) => GiftStore,
	leftOver: LeftOver,
	now: number
): Promise<boolean> {
	const found = await provider.findGift(id);
	if (found?.giverId !== giverId || !canTakeBack(found, now)) return false;
	// The money first, as with a plan (refunds.ts): broken off after it, the notice of the refund
	// or another try still ends the gift.
	await provider.refund(found, found.paid - found.refunded);
	await settleGift(provider, id, storeOf, leftOver);
	return true;
}
