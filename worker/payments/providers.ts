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
import { FILE_ROOM, PLANS_OPEN } from '../../src/lib/core/payments/plans.ts';
import {
	currentSubscriptions,
	endAll,
	ofProviders,
	pays,
	type KeptSubscription,
	type SubscriptionStore
} from '../../src/lib/core/payments/subscriptions.ts';
import type { WaitingPromo } from '../../src/lib/core/promo/rewards.ts';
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
export const isLocal = (url: URL) => url.hostname === 'localhost' || url.hostname === '127.0.0.1';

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
	profile(): Promise<{ given?: GivenPlan; gift?: WaitingGift; codePro?: WaitingPromo } | undefined>;
	gift(change: { start: true; now: number }): Promise<boolean>;
	promo(change: { start: { open: boolean }; now: number }): Promise<boolean>;
	promoSpace(now: number): Promise<number>;
}

/** `trial` is Pro with less of what costs us for each account, as nothing is paid for it yet. */
export type AccountPlan = 'free' | 'trial' | 'pro';

/**
 * The plan the account has now. Pro is given to it, whether or not payments are on, or paid for.
 * With neither, a friend's gift that waited for that starts (core/payments/gifts.ts), or else Pro
 * from a code (core/promo/), which may wait for the day Pro opens.
 */
export async function planOf(env: PaymentEnv, url: URL, account: PlanStore): Promise<AccountPlan> {
	const now = Date.now();
	const profile = await account.profile();
	if (givenNow(profile?.given, now)) return 'pro';
	const paid = await paidPlan(env, url, account);
	if (paid !== 'free') return paid;
	if (profile?.gift && (await account.gift({ start: true, now }))) return 'pro';
	const { codePro } = profile ?? {};
	if (!codePro || (codePro.opens && !PLANS_OPEN)) return 'free';
	return (await account.promo({ start: { open: PLANS_OPEN }, now })) ? 'pro' : 'free';
}

/** Whether the account has Pro now, a free trial of it included. */
export const hasPlan = async (env: PaymentEnv, url: URL, account: PlanStore): Promise<boolean> =>
	(await planOf(env, url, account)) !== 'free';

/**
 * The plan by what is kept with the account, for when someone else looks at it: nothing is asked
 * of a payment company, and a gift that waits goes on waiting until its owner is here.
 */
export async function keptPlan(
	env: PaymentEnv,
	url: URL,
	account: Pick<PlanStore, 'profile' | 'subscriptions'>
): Promise<AccountPlan> {
	const now = Date.now();
	if (givenNow((await account.profile())?.given, now)) return 'pro';
	return planBy(ofProviders(await account.subscriptions(), paymentProviders(env, url)), now);
}

/** What the account's subscriptions make its plan; `free` while payments are switched off. */
async function paidPlan(
	env: PaymentEnv,
	url: URL,
	account: SubscriptionStore
): Promise<AccountPlan> {
	const providers = paymentProviders(env, url);
	if (!providers.length) return 'free';
	const now = Date.now();
	// A provider that isn't answering takes nothing away: what it said last still counts.
	const mine = await currentSubscriptions(providers, account, now).catch(async () =>
		ofProviders(await account.subscriptions(), providers)
	);
	return planBy(mine, now);
}

function planBy(subscriptions: readonly KeptSubscription[], now: number): AccountPlan {
	const paying = subscriptions.filter((each) => pays(each, now));
	if (!paying.length) return 'free';
	return paying.every(({ trial }) => trial) ? 'trial' : 'pro';
}

/**
 * How many bytes of pictures and sounds the account may keep, by the plan it has now. A trial
 * keeps the free space: files stay when Pro ends, so a free week would fill it for good. Codes
 * add to either (core/promo/).
 */
export async function fileRoom(env: PaymentEnv, url: URL, account: PlanStore): Promise<number> {
	const [plan, more] = await Promise.all([
		planOf(env, url, account),
		account.promoSpace(Date.now())
	]);
	return (plan === 'pro' ? FILE_ROOM.pro : FILE_ROOM.free) + more;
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
