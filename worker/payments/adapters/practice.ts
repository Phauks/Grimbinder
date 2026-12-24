/**
 * A payment provider with no money and no other company, for local runs and tests: paying
 * always works at once. The second adapter, so the port is never shaped by Stripe alone. It
 * forgets everything when the local server stops, and `providers.ts` never gives it to a
 * deployed site.
 */
import { coverFees, type PaymentFees } from '../../../src/lib/core/payments/covered-fees.ts';
import { PAID_HASH } from '../../../src/lib/core/payments/payments-api.ts';
import type { FoundGift } from '../../../src/lib/core/payments/gifts.ts';
import type {
	CheckoutOrder,
	FoundSubscription,
	GiftOrder,
	LastPayment,
	Notice,
	PaymentProvider,
	PlanOffer,
	SubscriptionState
} from '../../../src/lib/core/payments/payment-provider.ts';

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;
/** Made up, and near what a card payment costs. */
const FEES = { rate: 0.071, fixed: 30 };
const GIFT_FEES = { rate: 0.064, fixed: 30 };

export class PracticePayments implements PaymentProvider {
	readonly id = 'practice-test';
	readonly plans = ['monthly', 'yearly'];
	readonly #sold = new Map<string, FoundSubscription>();
	/** By subscription: each is paid for once, and never renews. */
	readonly #paid = new Map<string, LastPayment>();
	readonly #gifts = new Map<string, FoundGift>();

	offers = async () => this.#offers(FEES);
	giftOffers = async () => this.#offers(GIFT_FEES);
	#offers(fees: PaymentFees): PlanOffer[] {
		return [
			{ plan: 'monthly', amount: 500, currency: 'USD', every: 'month' as const },
			{ plan: 'yearly', amount: 5000, currency: 'USD', every: 'year' as const }
		].map((offer) => ({ ...offer, covering: coverFees(offer.amount, fees) }));
	}

	/** Paid as soon as it is asked for: the page to pay on is the way back, naming the purchase. */
	async checkout({ accountId, plan, coversFees, returnTo }: CheckoutOrder): Promise<string> {
		const id = crypto.randomUUID();
		const from = Date.now();
		const until = from + (plan === 'yearly' ? 12 : 1) * MONTH_MS;
		const { amount, currency, covering } = (await this.offers()).find((it) => it.plan === plan)!;
		const paid = coversFees ? covering!.total : amount;
		this.#paid.set(id, { id, paidAt: from, paid, currency, refunded: 0, from, until });
		this.#sold.set(id, {
			id,
			accountId,
			plan,
			state: 'active',
			paidUntil: until,
			cancels: false,
			coversFees,
			customerId: undefined
		});
		return `${returnTo}${PAID_HASH}/${id}`;
	}

	async checkoutGift(asked: GiftOrder): Promise<string> {
		const { giverId, order, plan, coversFees, paidTo } = asked;
		const id = crypto.randomUUID();
		const { amount, currency, covering } = (await this.giftOffers()).find(
			(it) => it.plan === plan
		)!;
		this.#gifts.set(id, {
			id,
			giverId,
			order,
			months: plan === 'yearly' ? 12 : 1,
			paidAt: Date.now(),
			paid: coversFees ? covering!.total : amount,
			currency,
			refunded: 0
		});
		return `${paidTo}/${id}`;
	}

	async findGift(paymentId: string): Promise<FoundGift | undefined> {
		const gift = this.#gifts.get(paymentId);
		return gift && { ...gift };
	}

	/** `{ id, state? }` or `{ gift }`, "signed" with a header; a state is what happened to it, such as `late`. */
	async readNotice(headers: Headers, body: string): Promise<Notice> {
		if (headers.get('Practice-Signature') !== 'practice') return { genuine: false };
		const { id, state, gift } = JSON.parse(body) as {
			id?: string;
			state?: SubscriptionState;
			gift?: string;
		};
		if (gift) return { genuine: true, giftId: gift };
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

	async lastPayment(subscriptionId: string): Promise<LastPayment | undefined> {
		const payment = this.#paid.get(subscriptionId);
		return payment && { ...payment };
	}

	async refund(
		{ id, refunded }: Pick<LastPayment, 'id' | 'refunded'>,
		amount: number
	): Promise<void> {
		const payment = this.#paid.get(id) ?? this.#gifts.get(id);
		// Asked again with the payment as it was before: done already.
		if (payment?.refunded === refunded) payment.refunded += amount;
	}
}
