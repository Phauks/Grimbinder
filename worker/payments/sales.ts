/**
 * Picks who creators' sales go through, from the Worker's settings, apart from the plans'
 * (providers.ts), so either opens without the other. With `WORKSHOP_SALES` unset, as on every
 * site until Trevor sets it, nothing can be priced or bought.
 */
import type { SalesProvider } from '../../src/lib/core/payments/sales-provider.ts';
import { PracticeSales } from './adapters/practice-sales.ts';
import { StripeSales } from './adapters/stripe-sales.ts';
import type { PaymentEnv } from './providers.ts';

export interface SalesEnv extends Pick<PaymentEnv, 'STRIPE_KEY'> {
	/**
	 * The provider new sales go to, by its id: `stripe`, or `stripe-test` with a sandbox's keys.
	 * Unset, nothing can be priced or bought; what was bought stays, and can be refunded.
	 */
	WORKSHOP_SALES?: string;
	/** Secret: the signing secret of the endpoint that hears about creators' accounts. */
	STRIPE_SALES_NOTICE_SECRET?: string;
}

/** One for as long as the local server runs, which is how long it remembers. */
let practice: PracticeSales | undefined;

/** Every provider this Worker can ask about a sale, open for new ones or not. */
export function salesProviders(env: SalesEnv, url: URL): SalesProvider[] {
	const providers: SalesProvider[] = [];
	if (env.STRIPE_KEY && env.STRIPE_SALES_NOTICE_SECRET) {
		providers.push(
			new StripeSales({ key: env.STRIPE_KEY, noticeSecret: env.STRIPE_SALES_NOTICE_SECRET })
		);
	}
	const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
	if (local && env.WORKSHOP_SALES === 'practice-test') {
		providers.push((practice ??= new PracticeSales()));
	}
	return providers;
}

/** The one new sales go to; undefined while they are off. */
export const salesOpen = (
	env: SalesEnv,
	providers: readonly SalesProvider[]
): SalesProvider | undefined => providers.find(({ id }) => id === env.WORKSHOP_SALES);
