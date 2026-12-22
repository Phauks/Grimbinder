/**
 * A payment provider with no money and no other company, for local runs and tests: paying
 * always works at once. The second adapter, so the port is never shaped by Stripe alone. It
 * forgets everything when the local server stops, and `providers.ts` never gives it to a
 * deployed site.
 */
import { coverFees } from '../../../src/lib/core/payments/covered-fees.ts';
import type {
	CheckoutOrder,
	FoundSubscription,
	Notice,
	PaymentProvider,
	PlanOffer,
	SubscriptionState
} from '../../../src/lib/core/payments/payment-provider.ts';

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;
/** Made up, and near what a card payment costs. */
const FEES = { rate: 0.071, fixed: 30 };

export class PracticePayments implements PaymentProvider {
	readonly id = 'practice-test';
	readonly plans = ['monthly', 'yearly'];
	readonly #sold = new Map<string, FoundSubscription>();

	async offers(): Promise<PlanOffer[]> {
		return [
			{ plan: 'monthly', amount: 500, currency: 'USD', every: 'month' as const },
			{ plan: 'yearly', amount: 5000, currency: 'USD', every: 'year' as const }
		].map((offer) => ({ ...offer, covering: coverFees(offer.amount, FEES) }));
	}

	/** Paid as soon as it is asked for: the page to pay on is the way back, naming the purchase. */
	async checkout({ accountId, plan, coversFees, returnTo }: CheckoutOrder): Promise<string> {
		const id = crypto.randomUUID();
		this.#sold.set(id, {
			id,
			accountId,
			plan,
			state: 'active',
			paidUntil: Date.now() + (plan === 'yearly' ? 12 : 1) * MONTH_MS,
			cancels: false,
			coversFees,
			customerId: undefined
		});
		return `${returnTo}#${id}`;
	}

	/** `{ id, state? }`, "signed" with a header; a state is what happened to it, such as `late`. */
	async readNotice(headers: Headers, body: string): Promise<Notice> {
		if (headers.get('Practice-Signature') !== 'practice') return { genuine: false };
		const { id, state } = JSON.parse(body) as { id?: string; state?: SubscriptionState };
		const sold = id && this.#sold.get(id);
		if (sold && state) sold.state = state;
		return { genuine: true, subscriptionId: id };
	}

	async find(subscriptionId: string): Promise<FoundSubscription | undefined> {
		const sold = this.#sold.get(subscriptionId);
		return sold && { ...sold };
	}

	async coverFees(subscriptionId: string, covers: boolean): Promise<void> {
		const sold = this.#sold.get(subscriptionId);
		if (sold) sold.coversFees = covers;
	}

	async cancel(subscriptionId: string, when: 'period-end' | 'now'): Promise<void> {
		const sold = this.#sold.get(subscriptionId);
		if (!sold) return;
		sold.cancels = true;
		if (when === 'now') sold.state = 'ended';
	}
}
