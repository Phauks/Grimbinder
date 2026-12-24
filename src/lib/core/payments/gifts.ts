/**
 * Pro bought for a friend (Trevor, 2026-12-24: "allow users to give memberships to other users",
 * for "their friends in the app"). It is one payment for a set time and never renews. While the
 * friend has Pro another way it waits, and starts when that ends. The buyer can have all of it
 * back for as long as any payment (refunds.ts); after that it is the friend's.
 */
import type { PaymentProvider } from './payment-provider.ts';
import { FULL_REFUND_DAYS } from './refunds.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A gift as its provider has it now. */
export interface FoundGift {
	/** The provider's own id for the payment. */
	id: string;
	giverId: string;
	toId: string;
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
export interface KeptGift extends Omit<FoundGift, 'giverId'> {
	/** `PaymentProvider.id`. */
	provider: string;
}

/** A gift for an account, as its own storage takes it in. */
export interface NewGift {
	id: string;
	giverId: string;
	/** The giver's username. */
	from: string;
	months: number;
}

/** Where one account's gifts are kept. */
export interface GiftStore {
	/** Takes a gift in, once however often it is sent. False when the account doesn't exist. */
	receiveGift(gift: NewGift): Promise<boolean>;
	/** A gift that was paid back ends now, or never starts. */
	endGift(id: string): Promise<void>;
	/** Those it paid for, the newest first. */
	giftsGiven(): Promise<KeptGift[]>;
	keepGiftGiven(gift: KeptGift): Promise<void>;
}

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
	nameOf: (accountId: string) => Promise<string>
): Promise<FoundGift | undefined> {
	const found = await provider.findGift(id);
	if (!found) return undefined;
	const { giverId, ...gift } = found;
	const giver = storeOf(giverId);
	const keep = (refunded: number) =>
		giver.keepGiftGiven({ ...gift, refunded, provider: provider.id });
	if (paidBack(found)) {
		await storeOf(found.toId).endGift(id);
		await keep(found.refunded);
		return found;
	}
	const from = await nameOf(giverId);
	if (await storeOf(found.toId).receiveGift({ id, giverId, from, months: found.months })) {
		await keep(found.refunded);
	} else if (!(await giver.giftsGiven()).some((each) => each.id === id)) {
		// Paid for after the friend's account was deleted: nobody could ever use it.
		await provider.refund(found, found.paid - found.refunded);
		await keep(found.paid);
	}
	return found;
}

/** Gives all of it back and ends it. False, with nothing done, once it is the friend's to keep. */
export async function takeBackGift(
	provider: PaymentProvider,
	id: string,
	giverId: string,
	storeOf: (accountId: string) => GiftStore,
	now: number
): Promise<boolean> {
	const found = await provider.findGift(id);
	if (found?.giverId !== giverId || !canTakeBack(found, now)) return false;
	// The money first, as with a plan (refunds.ts): broken off after it, the notice of the refund
	// or another try still ends the gift.
	await provider.refund(found, found.paid - found.refunded);
	await settleGift(provider, id, storeOf, async () => '');
	return true;
}
