/**
 * Picks the payment adapters from the Worker's settings. With none of them set, as on every
 * site until Trevor sets them, there are no payments at all: worker/payments/routes.ts answers
 * 404 and nobody can buy anything.
 */
import { readFees } from '../../src/lib/core/payments/covered-fees.ts';
import {
	givenNow,
	type GivenPlan,
	type WaitingGift
} from '../../src/lib/core/payments/given-plan.ts';
import type { PaymentProvider } from '../../src/lib/core/payments/payment-provider.ts';
import { FILE_ROOM } from '../../src/lib/core/payments/plans.ts';
import {
	currentSubscriptions,
	endAll,
	ofProviders,
	pays,
	type SubscriptionStore
} from '../../src/lib/core/payments/subscriptions.ts';
import { PracticePayments } from './adapters/practice.ts';
import { StripePayments, type StripePrices } from './adapters/stripe.ts';

export interface PaymentEnv {
	/**
	 * The provider new purchases go to, by its id: `stripe`, or `stripe-test` with a sandbox's
	 * keys. Unset, nothing is on sale; subscriptions already bought go on.
	 */
	PAYMENT_PROVIDER?: string;
	/** Secrets: Stripe's API key and its webhook endpoint's signing secret. */
	STRIPE_KEY?: string;
	STRIPE_NOTICE_SECRET?: string;
	/**
	 * Stripe's price for each plan we name, such as `monthly=price_123,yearly=price_456`. A
	 * second one after a slash, `monthly=price_123/price_789`, is the same plan at the price that
	 * covers the payment fees.
	 */
	STRIPE_PRICES?: string;
	/** What Stripe takes from a payment, as `7.1%+30`: a share, and cents. */
	STRIPE_FEES?: string;
	/** The same for a gift, which is no subscription and costs less: `6.4%+30`. */
	STRIPE_GIFT_FEES?: string;
	/** `on` sells through Managed Payments, where Stripe is the seller and handles sales tax. */
	STRIPE_MANAGED?: string;
}

/** One for as long as the local server runs, which is how long it remembers. */
let practice: PracticePayments | undefined;

function pricesOf(setting = ''): Map<string, StripePrices> {
	const prices = new Map<string, StripePrices>();
	for (const pair of setting.split(',')) {
		const [plan, plain, covering] = pair.split(/[=/]/).map((part) => part.trim());
		if (plan && plain) prices.set(plan, { plain, covering: covering || undefined });
	}
	return prices;
}

/** By address, as the sign-in codes shown on screen are (account/email.ts). */
const isLocal = (url: URL) => url.hostname === 'localhost' || url.hostname === '127.0.0.1';

/** Every provider this Worker can talk to, on sale or not. */
export function paymentProviders(env: PaymentEnv, url: URL): PaymentProvider[] {
	const providers: PaymentProvider[] = [];
	if (env.STRIPE_KEY && env.STRIPE_NOTICE_SECRET) {
		providers.push(
			new StripePayments({
				key: env.STRIPE_KEY,
				noticeSecret: env.STRIPE_NOTICE_SECRET,
				prices: pricesOf(env.STRIPE_PRICES),
				fees: readFees(env.STRIPE_FEES ?? ''),
				giftFees: readFees(env.STRIPE_GIFT_FEES ?? ''),
				managed: env.STRIPE_MANAGED === 'on'
			})
		);
	}
	if (isLocal(url) && env.PAYMENT_PROVIDER === 'practice-test') {
		providers.push((practice ??= new PracticePayments()));
	}
	return providers;
}

/** The one new purchases go to; undefined while nothing is on sale. */
export function onSale(
	env: PaymentEnv,
	providers: readonly PaymentProvider[]
): PaymentProvider | undefined {
	return providers.find(({ id }) => id === env.PAYMENT_PROVIDER);
}

/**
 * Whether what it sells is only for an admin to try: a sandbox takes card numbers anyone can look
 * up, so on a real site they would buy Pro with no money.
 */
export const adminsOnly = ({ id }: Pick<PaymentProvider, 'id'>, url: URL): boolean =>
	id.endsWith('-test') && !isLocal(url);

/** An account's subscriptions, and the Pro it was given. */
export interface PlanStore extends SubscriptionStore {
	profile(): Promise<{ given?: GivenPlan; gift?: WaitingGift } | undefined>;
	gift(change: { start: true; now: number }): Promise<boolean>;
}

/**
 * Whether the account has Pro now: given to it, whether or not payments are on, or paid for. With
 * neither, a friend's gift that waited for that starts (core/payments/gifts.ts).
 */
export async function hasPlan(env: PaymentEnv, url: URL, account: PlanStore): Promise<boolean> {
	const now = Date.now();
	const profile = await account.profile();
	if (givenNow(profile?.given, now) || (await paysNow(env, url, account))) return true;
	return profile?.gift !== undefined && account.gift({ start: true, now });
}

/** Whether the account pays now; no while payments are switched off. */
async function paysNow(env: PaymentEnv, url: URL, account: SubscriptionStore): Promise<boolean> {
	const providers = paymentProviders(env, url);
	if (!providers.length) return false;
	const now = Date.now();
	// A provider that isn't answering takes nothing away: what it said last still counts.
	const mine = await currentSubscriptions(providers, account, now).catch(async () =>
		ofProviders(await account.subscriptions(), providers)
	);
	return mine.some((each) => pays(each, now));
}

/** How many bytes of pictures and sounds the account may keep, by the plan it has now. */
export async function fileRoom(env: PaymentEnv, url: URL, account: PlanStore): Promise<number> {
	return (await hasPlan(env, url, account)) ? FILE_ROOM.pro : FILE_ROOM.free;
}

/**
 * Ends an account's subscriptions, before it is deleted. False when one couldn't be: the
 * account must stay, or its owner would go on paying with no way to stop.
 */
export async function endSubscriptions(
	env: PaymentEnv,
	url: URL,
	account: SubscriptionStore
): Promise<boolean> {
	try {
		await endAll(paymentProviders(env, url), account);
		return true;
	} catch (error) {
		console.error('payments: could not end a subscription', error);
		return false;
	}
}
