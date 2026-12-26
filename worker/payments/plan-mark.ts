/** Which word an account may show by its name: that it supports the app, or has Pro (plan M196). */
import type { PlanMark } from '../../src/lib/core/profile/plan-mark.ts';
import type { PaymentProvider } from '../../src/lib/core/payments/payment-provider.ts';
import {
	currentSubscriptions,
	ofProviders,
	pays,
	type KeptSubscription
} from '../../src/lib/core/payments/subscriptions.ts';
import { isSupport } from '../../src/lib/core/payments/support.ts';
import { userStub, type AccountEnv } from '../account/objects.ts';
import { keptPlan, paymentProviders, planOf, type PaymentEnv } from './providers.ts';

/** Whether the account gives monthly now, or gave once and kept it that way. */
export async function supports(
	env: AccountEnv,
	providers: readonly PaymentProvider[],
	accountId: string,
	now: number
): Promise<boolean> {
	const account = userStub(env, accountId);
	// A payment company that isn't answering changes nothing: what it said last still counts.
	const mine = await currentSubscriptions(providers, account, now).catch(async () =>
		ofProviders(await account.subscriptions(), providers)
	);
	return supportsBy(env, mine, accountId, now);
}

async function supportsBy(
	env: AccountEnv,
	subscriptions: readonly KeptSubscription[],
	accountId: string,
	now: number
): Promise<boolean> {
	if (subscriptions.some((each) => isSupport(each.plan) && pays(each, now))) return true;
	return gaveOnce(env, accountId);
}

/** Whether it gave once and didn't have all of it back. */
export async function gaveOnce(env: AccountEnv, accountId: string): Promise<boolean> {
	const given = await userStub(env, accountId).giftsGiven();
	return given.some(({ toId, paid, refunded }) => toId === accountId && refunded < paid);
}

/** Undefined without Pro, and during a free trial, which nothing is paid for yet. */
export async function planMark(
	env: AccountEnv & PaymentEnv,
	url: URL,
	accountId: string
): Promise<PlanMark | undefined> {
	if ((await planOf(env, url, userStub(env, accountId))) !== 'pro') return undefined;
	const providers = paymentProviders(env, url);
	return (await supports(env, providers, accountId, Date.now())) ? 'supporter' : 'pro';
}

/** The same for someone else who looks at the account: it only reads what is kept there. */
export async function markSeen(
	env: AccountEnv & PaymentEnv,
	url: URL,
	accountId: string
): Promise<PlanMark | undefined> {
	const account = userStub(env, accountId);
	if ((await keptPlan(env, url, account)) !== 'pro') return undefined;
	const kept = ofProviders(await account.subscriptions(), paymentProviders(env, url));
	return (await supportsBy(env, kept, accountId, Date.now())) ? 'supporter' : 'pro';
}
