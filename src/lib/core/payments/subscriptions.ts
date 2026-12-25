/**
 * What the app does with subscriptions, whichever provider they come from. Pure: the provider
 * and the place an account's subscriptions are kept are both handed in.
 */
import {
	isTestProvider,
	type FoundSubscription,
	type PaymentProvider
} from './payment-provider.ts';

/** A subscription as kept with its account. */
export interface KeptSubscription extends Omit<FoundSubscription, 'accountId'> {
	/** `PaymentProvider.id`. */
	provider: string;
}

/** Where one account's subscriptions are kept (the account's own storage on the server). */
export interface SubscriptionStore {
	subscriptions(): Promise<KeptSubscription[]>;
	/**
	 * Keeps what the provider said, unless something asked later is already kept (`askedAt`).
	 * False when the account doesn't exist.
	 */
	keepSubscription(subscription: KeptSubscription, askedAt: number): Promise<boolean>;
}

/**
 * How long a renewal may take to reach us before the paid features stop. Stripe, for one, waits
 * about an hour before it charges a renewal, and retries a notice we missed for up to 3 days.
 */
export const RENEWAL_GRACE_MS = 3 * 24 * 60 * 60 * 1000;

/** Whether this subscription pays for the account now. A late one counts while the card is retried. */
export function pays(subscription: KeptSubscription, now: number): boolean {
	return now < paysUntil(subscription);
}

/** When it stops paying unless it is paid for again; 0 when it doesn't pay at all. */
export function paysUntil({ state, paidUntil, cancels }: KeptSubscription): number {
	if (state !== 'active' && state !== 'late') return 0;
	return paidUntil + (cancels ? 0 : RENEWAL_GRACE_MS);
}

/** Those bought through a provider this server runs: a sandbox's never count on the live site. */
export function ofProviders(
	subscriptions: readonly KeptSubscription[],
	providers: readonly PaymentProvider[]
): KeptSubscription[] {
	return subscriptions.filter(({ provider }) => providers.some(({ id }) => id === provider));
}

/** What the provider has for `id` now, kept with its account; undefined when no account has it. */
export async function refresh(
	provider: PaymentProvider,
	id: string,
	storeOf: (accountId: string) => SubscriptionStore
): Promise<(KeptSubscription & { accountId: string }) | undefined> {
	// Taken before asking, so of two answers the one asked for later is kept.
	const askedAt = Date.now();
	const found = await provider.find(id);
	// Something else sold through the same provider account.
	if (!found?.accountId) return undefined;
	const { accountId, ...subscription } = found;
	const now = { ...subscription, provider: provider.id };
	const kept = await storeOf(accountId).keepSubscription(now, askedAt);
	// Paid for after its account was deleted: nobody could use it, or cancel it.
	if (!kept && found.state !== 'ended') await provider.cancel(id, 'now');
	return kept ? { ...now, accountId } : undefined;
}

/**
 * The account's subscriptions, first asking again about any whose paid time has run out: a
 * notice can get lost, and not every provider sends one for a renewal or an ending.
 */
export async function currentSubscriptions(
	providers: readonly PaymentProvider[],
	store: SubscriptionStore,
	now: number
): Promise<KeptSubscription[]> {
	const kept = ofProviders(await store.subscriptions(), providers);
	const due = kept.filter(({ state, paidUntil }) => state !== 'ended' && paidUntil <= now);
	if (!due.length) return kept;
	await Promise.all(
		due.map((subscription) =>
			refresh(providerOf(providers, subscription), subscription.id, () => store)
		)
	);
	return ofProviders(await store.subscriptions(), providers);
}

/** Stops every subscription that would renew; what is paid for stays until it runs out. */
export async function stopRenewing(
	providers: readonly PaymentProvider[],
	store: SubscriptionStore
): Promise<void> {
	for (const { provider, id, state, cancels, trial } of ofProviders(
		await store.subscriptions(),
		providers
	)) {
		if (state === 'ended' || cancels) continue;
		const from = providerOf(providers, { provider });
		// One that never started has no paid time to wait out, and nor has a trial that is over: its
		// first payment would only be tried again.
		const over = state === 'waiting' || (trial && state === 'late');
		await from.cancel(id, over ? 'now' : 'period-end');
		await refresh(from, id, () => store);
	}
}

/**
 * Ends every subscription before its account is deleted. Throws when a real one can't be ended:
 * the account must stay then, or its owner would go on paying with no way to stop.
 */
export async function endAll(
	providers: readonly PaymentProvider[],
	store: SubscriptionStore
): Promise<void> {
	for (const { provider, id, state } of await store.subscriptions()) {
		if (state === 'ended') continue;
		const from = providers.find((each) => each.id === provider);
		if (from) await from.cancel(id, 'now');
		else if (!isTestProvider(provider)) throw new Error(`No ${provider} to cancel ${id} with`);
	}
}

function providerOf(
	providers: readonly PaymentProvider[],
	{ provider }: Pick<KeptSubscription, 'provider'>
): PaymentProvider {
	return providers.find(({ id }) => id === provider)!;
}
