/**
 * Picks the payment adapters from the Worker's settings. With none of them set, as on every
 * site until Trevor sets them, there are no payments at all: worker/payments/routes.ts answers
 * 404 and nobody can buy anything.
 */
import type { PaymentProvider } from '../../src/lib/core/payments/payment-provider.ts';
import { endAll, type SubscriptionStore } from '../../src/lib/core/payments/subscriptions.ts';
import { PracticePayments } from './adapters/practice.ts';
import { StripePayments } from './adapters/stripe.ts';

export interface PaymentEnv {
	/**
	 * The provider new purchases go to, by its id: `stripe`, or `stripe-test` with a sandbox's
	 * keys. Unset, nothing is on sale; subscriptions already bought go on.
	 */
	PAYMENT_PROVIDER?: string;
	/** Secrets: Stripe's API key and its webhook endpoint's signing secret. */
	STRIPE_KEY?: string;
	STRIPE_NOTICE_SECRET?: string;
	/** Stripe's price for each plan we name, such as `monthly=price_123,yearly=price_456`. */
	STRIPE_PRICES?: string;
	/** `on` sells through Managed Payments, where Stripe is the seller and handles sales tax. */
	STRIPE_MANAGED?: string;
}

/** One for as long as the local server runs, which is how long it remembers. */
let practice: PracticePayments | undefined;

function pricesOf(setting = ''): Map<string, string> {
	return new Map(
		setting
			.split(',')
			.map((pair) => pair.split('=').map((part) => part.trim()))
			.filter((pair): pair is [string, string] => Boolean(pair[0] && pair[1]))
	);
}

/** Every provider this Worker can talk to, on sale or not. */
export function paymentProviders(env: PaymentEnv, url: URL): PaymentProvider[] {
	const providers: PaymentProvider[] = [];
	if (env.STRIPE_KEY && env.STRIPE_NOTICE_SECRET) {
		providers.push(
			new StripePayments({
				key: env.STRIPE_KEY,
				noticeSecret: env.STRIPE_NOTICE_SECRET,
				prices: pricesOf(env.STRIPE_PRICES),
				managed: env.STRIPE_MANAGED === 'on'
			})
		);
	}
	// By address, as the sign-in codes shown on screen are (account/email.ts).
	const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
	if (local && env.PAYMENT_PROVIDER === 'practice-test') {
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
