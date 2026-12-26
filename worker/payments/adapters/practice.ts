/**
 * A payment provider with no money and no other company, for local runs and tests: paying
 * always works at once. The second adapter, so the port is never shaped by Stripe alone. It
 * forgets everything when the local server stops, and `providers.ts` never gives it to a
 * deployed site.
 */
import { coverFees, type PaymentFees } from '../../../src/lib/core/payments/covered-fees.ts';
import { isSupport, SUPPORT_AMOUNTS, supportPlan } from '../../../src/lib/core/payments/support.ts';
import { PAID_HASH } from '../../../src/lib/core/payments/payments-api.ts';
import { canGive, type FoundGift } from '../../../src/lib/core/payments/gifts.ts';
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

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_MS = 30 * DAY_MS;
/** Made up, and near what a card payment costs. */
const FEES = { rate: 0.071, fixed: 30 };
const GIFT_FEES = { rate: 0.064, fixed: 30 };

export class PracticePayments implements PaymentProvider {
	readonly id = 'practice-test';
	readonly plans = [
		'monthly',
		'yearly',
		'monthly-4',
		'yearly-4',
		...SUPPORT_AMOUNTS.map(supportPlan)
	];
	readonly #sold = new Map<string, FoundSubscription>();
	/** By subscription: each is paid for once, and never renews. */
	readonly #paid = new Map<string, LastPayment>();
	readonly #gifts = new Map<string, FoundGift>();
	/** The card that pays, by subscription, once a notice names it. */
	readonly #cards = new Map<string, string>();

	offers = async () => this.#offers(FEES);
	giftOffers = async () => this.#offers(GIFT_FEES).filter(({ plan }) => canGive(plan));
	#offers(fees: PaymentFees): PlanOffer[] {
		return [
			{ plan: 'monthly', amount: 500, currency: 'USD', every: 'month' as const },
			{ plan: 'yearly', amount: 5000, currency: 'USD', every: 'year' as const },
			{ plan: 'monthly-4', amount: 1400, currency: 'USD', every: 'month' as const },
			{ plan: 'yearly-4', amount: 14_000, currency: 'USD', every: 'year' as const },
			...SUPPORT_AMOUNTS.map((amount) => ({
				plan: supportPlan(amount),
				amount,
				currency: 'USD',
				every: 'month' as const
			}))
		].map((offer) => ({
			...offer,
			// Whoever gives more than Pro costs isn't asked for the fees too.
			...(!isSupport(offer.plan) && { covering: coverFees(offer.amount, fees) })
		}));
	}

	/** Paid as soon as it is asked for: the page to pay on is the way back, naming the purchase. */
	async checkout(order: CheckoutOrder): Promise<string> {
		const { accountId, plan, coversFees, freeDays, returnTo } = order;
		const id = crypto.randomUUID();
		const from = Date.now();
		const until =
			from + (freeDays ? freeDays * DAY_MS : (plan.startsWith('yearly') ? 12 : 1) * MONTH_MS);
		const { amount, currency, covering } = (await this.offers()).find((it) => it.plan === plan)!;
		const paid = coversFees ? covering!.total : amount;
		if (!freeDays) {
			this.#paid.set(id, { id, paidAt: from, paid, currency, refunded: 0, from, until });
		}
		this.#sold.set(id, {
			id,
			accountId,
			plan,
			state: 'active',
			paidUntil: until,
			trial: Boolean(freeDays),
			cancels: false,
			coversFees,
			customerId: undefined
		});
		return `${returnTo}${PAID_HASH}/${id}`;
	}

	async checkoutGift(asked: GiftOrder): Promise<string> {
		const { giverId, order, plan, coversFees, own, paidTo } = asked;
		const id = crypto.randomUUID();
		const { amount, currency, covering } = this.#offers(GIFT_FEES).find((it) => it.plan === plan)!;
		this.#gifts.set(id, {
			id,
			giverId,
			order,
			months: own?.months ?? (plan === 'yearly' ? 12 : 1),
			paidAt: Date.now(),
			paid: own?.amount ?? (coversFees ? covering!.total : amount),
			currency,
			refunded: 0
		});
		return `${paidTo}/${id}`;
	}

	async findGift(paymentId: string): Promise<FoundGift | undefined> {
		const gift = this.#gifts.get(paymentId);
		return gift && { ...gift };
	}

	/**
	 * `{ id, state?, card?, paidUntil? }`, `{ gift }` or `{ moneyBack }`, "signed" with a header.
	 * What comes with an `id` is what happened to it, such as `late`, or the card that pays for it.
	 * `moneyBack` is a subscription whose payment went back outside the app.
	 */
	async readNotice(headers: Headers, body: string): Promise<Notice> {
		if (headers.get('Practice-Signature') !== 'practice') return { genuine: false };
		const { id, state, card, paidUntil, gift, moneyBack } = JSON.parse(body) as {
			id?: string;
			state?: SubscriptionState;
			card?: string;
			paidUntil?: number;
			gift?: string;
			moneyBack?: string;
		};
		if (gift) return { genuine: true, giftId: gift };
		const back = moneyBack && this.#paid.get(moneyBack);
		if (back) {
			back.refunded = back.paid;
			return { genuine: true, moneyBackId: moneyBack };
		}
		const sold = id && this.#sold.get(id);
		if (sold && state) sold.state = state;
		if (sold && paidUntil) sold.paidUntil = paidUntil;
		if (sold && card) this.#cards.set(sold.id, card);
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

	async cardOf(subscriptionId: string): Promise<string | undefined> {
		return this.#cards.get(subscriptionId);
	}

	async lastPayment(subscriptionId: string): Promise<LastPayment | undefined> {
		const payment = this.#paid.get(subscriptionId);
		return payment && { ...payment };
	}

	/** Each subscription is paid for once, under its own id. */
	async subscriptionOf(paymentId: string): Promise<string | undefined> {
		return this.#paid.has(paymentId) ? paymentId : undefined;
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
