/** Which word an account may show by its name: that it supports the app, or has Pro (plan M196). */
import type { PlanMark } from '../../src/lib/core/profile/plan-mark.ts';
import type { PaymentProvider } from '../../src/lib/core/payments/payment-provider.ts';
import {
	currentSubscriptions,
	ofProviders,
	pays
} from '../../src/lib/core/payments/subscriptions.ts';
import { isSupport } from '../../src/lib/core/payments/support.ts';
import { userStub, type AccountEnv } from '../account/objects.ts';
import { paymentProviders, planOf, type PaymentEnv } from './providers.ts';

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
	if (mine.some((each) => isSupport(each.plan) && pays(each, now))) return true;
	const given = await account.giftsGiven();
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
