/**
 * `/api/payments`: a signed-in account's subscription, and the providers' notices. Off (404)
 * until a provider is set up (providers.ts). Card details never come here: people pay on the
 * provider's page.
 */
import {
	PAYMENTS_API,
	CANCEL_API,
	CHECKOUT_API,
	COVER_FEES_API,
	CREDITS_API,
	GIFTS_API,
	MANAGE_API,
	NOTICES_API,
	REFUND_API,
	SHARED_API
} from '../../src/lib/core/payments/payments-api.ts';
import type {
	PaymentsPage,
	PaymentsRefund,
	PaymentsStatus
} from '../../src/lib/core/payments/payments-api.ts';
import { AGES } from '../../src/lib/core/ages.ts';
import { mayAskToCover } from '../../src/lib/core/payments/covered-fees.ts';
import type { PaymentProvider, PlanOffer } from '../../src/lib/core/payments/payment-provider.ts';
import { canGive } from '../../src/lib/core/payments/gifts.ts';
import { peopleOn } from '../../src/lib/core/payments/shared-plan.ts';
import { isSupport } from '../../src/lib/core/payments/support.ts';
import { quoteFor, refundAndEnd } from '../../src/lib/core/payments/refunds.ts';
import { TRIAL_DAYS, trialEnds, type TrialOffer } from '../../src/lib/core/payments/trials.ts';
import {
	currentSubscriptions,
	ofProviders,
	pays,
	refresh,
	stopRenewing,
	type KeptSubscription
} from '../../src/lib/core/payments/subscriptions.ts';
import { readCappedText } from '../../src/lib/core/sync/request-body.ts';
import { proveFirst } from '../account/confirm-routes.ts';
import { isAdult, userStub, type AccountEnv } from '../account/objects.ts';
import { getUser, isKeyRequest, readBody, sameOriginJson } from '../account/routes.ts';
import type { EmailEnv } from '../account/email.ts';
import { isAdmin, type AdminsEnv } from '../admins.ts';
import type { BookEnv } from '../friends/routes.ts';
import { followShared } from '../friends/shared-plan.ts';
import { noStore, text } from '../http.ts';
import type { LimitsEnv } from '../rate-limits.ts';
import type { ReportBoxEnv } from '../report-box.ts';
import {
	creditAfterMoneyBack,
	creditAfterRefund,
	handleOwnCredits,
	publicCredits
} from './credits.ts';
import { handleGifts, takeGiftNotice } from './gifts.ts';
import { handleOpenGift } from './open-gift-routes.ts';
import { adminsOnly, onSale, paymentProviders, type PaymentEnv } from './providers.ts';
import { changeShared, sharedOf } from './shared.ts';
import { settleTrial, trialOffer, type TrialEnv } from './trials.ts';

export type PaymentRoutesEnv = AccountEnv &
	AdminsEnv &
	PaymentEnv &
	TrialEnv &
	EmailEnv &
	ReportBoxEnv &
	LimitsEnv &
	BookEnv & { PAYMENT_STARTS?: RateLimit; PROMO_TRIES: RateLimit };

/** More than any provider's notice; Stripe's are a few KB. */
const MAX_NOTICE_BYTES = 256_000;

const NO_COVERING = 'You can’t cover the fees on this plan.';

const NO_SUBSCRIPTION = 'This account has no subscription.';

const NO_TRIAL: Record<Exclude<TrialOffer, 'open'>, string> = {
	used: 'You’ve had a free trial or Pro already.',
	full: 'All of this month’s free trials have started. Try again next month.'
};

const answer = (body: PaymentsStatus | PaymentsPage | PaymentsRefund) =>
	Response.json(body, { headers: noStore });

/** Undefined for any other path. */
export async function handlePayments(
	request: Request,
	env: PaymentRoutesEnv,
	url: URL
): Promise<Response | undefined> {
	const path = url.pathname;
	if (path !== PAYMENTS_API && !path.startsWith(`${PAYMENTS_API}/`)) return undefined;
	const providers = paymentProviders(env, url);
	if (!providers.length) return text('Not found', 404);
	try {
		if (path.startsWith(NOTICES_API)) {
			const provider = providers.find(({ id }) => id === path.slice(NOTICES_API.length));
			if (!provider) return text('Not found', 404);
			return await takeNotice(request, env, url, provider);
		}
		const credits = await publicCredits(request, env, url);
		if (credits) return credits;
		const openGift = await handleOpenGift(request, env, url);
		if (openGift) return openGift;
		return await handleAccountPayments(request, env, url, providers);
	} catch (error) {
		// A provider that gets an error sends its notice again later.
		console.error('payments:', error);
		return text('We couldn’t reach the payment company. Try again in a minute.', 502);
	}
}

/** A provider says a subscription or a gift changed. Only its signature says who sent it. */
async function takeNotice(
	request: Request,
	env: PaymentRoutesEnv,
	url: URL,
	provider: PaymentProvider
): Promise<Response> {
	if (request.method !== 'POST') return text('Method not allowed', 405);
	const now = Date.now();
	const body = await readCappedText(request, MAX_NOTICE_BYTES);
	if (body === undefined) return text('Too large', 413);
	const notice = await provider.readNotice(request.headers, body, now);
	if (!notice.genuine) return text('Not signed', 400);
	if (notice.subscriptionId) {
		const found = await refresh(provider, notice.subscriptionId, (id) => userStub(env, id));
		if (found && peopleOn(found.plan) > 1) {
			const mine = ofProviders(await userStub(env, found.accountId).subscriptions(), [provider]);
			await followShared(env, found.accountId, mine, now);
		}
		if (found?.trial && found.state === 'active') await settleTrial(env, url, provider, found, now);
	}
	if (notice.giftId) await takeGiftNotice(env, url, provider, notice.giftId);
	if (notice.moneyBackId) await creditAfterMoneyBack(env, provider, notice.moneyBackId);
	return new Response(null, { status: 204, headers: noStore });
}

async function handleAccountPayments(
	request: Request,
	env: PaymentRoutesEnv,
	url: URL,
	providers: readonly PaymentProvider[]
): Promise<Response> {
	// An API key never buys or cancels anything.
	const auth = isKeyRequest(request) ? undefined : await getUser(request, env);
	if (!auth) return text('Sign in first.', 401);
	const user = userStub(env, auth.userId);
	const now = Date.now();
	const path = url.pathname;
	const sold = onSale(env, providers);
	const selling =
		sold && adminsOnly(sold, url) && !(await isAdmin(env, url, auth)) ? undefined : sold;
	// Fixed, so a link can't send anyone who has just paid to another site.
	const returnTo = `${url.origin}/account`;
	const mayAsk = mayAskToCover(request.cf?.country as string | undefined);
	/** What this person can buy: without the covering prices where they may not be asked. */
	const offersOf = async (provider: PaymentProvider): Promise<PlanOffer[]> =>
		(await provider.offers()).map((offer) => (mayAsk ? offer : { ...offer, covering: undefined }));
	const status = async () => {
		const [mine, plans] = await Promise.all([
			currentSubscriptions(providers, user, now),
			selling ? offersOf(selling) : []
		]);
		const [trial, shared] = await Promise.all([
			selling && trialOffer(env, url, auth.userId, mine, now),
			sharedOf(env, auth.userId, mine, now)
		]);
		return answer({ ...statusOf(mine, providers, plans, now), trial, shared });
	};

	const covering = async (provider: PaymentProvider, plan: string) =>
		(await offersOf(provider)).find((offer) => offer.plan === plan)?.covering;

	/** The subscription that pays for the account now, with its provider. */
	const paying = async () => {
		const mine = await currentSubscriptions(providers, user, now);
		const subscription = mine.find((each) => pays(each, now));
		const provider = providers.find(({ id }) => id === subscription?.provider);
		return subscription && provider ? { subscription, provider } : undefined;
	};

	if (path.startsWith(GIFTS_API)) {
		if (request.method !== 'GET' && !sameOriginJson(request, url)) {
			return text('This request must come from the app.', 403);
		}
		return handleGifts(request, env, url, { accountId: auth.userId, providers, selling, mayAsk });
	}
	if (path.startsWith(CREDITS_API) && (request.method === 'GET' || sameOriginJson(request, url))) {
		const own = await handleOwnCredits(request, env, url, providers, auth.userId, now);
		if (own) return own;
	}
	if (request.method === 'GET') {
		if (path === PAYMENTS_API) return status();
		if (path !== REFUND_API) return text('Not found', 404);
		const it = await paying();
		if (!it) return text(NO_SUBSCRIPTION, 404);
		return answer({ refund: (await quoteFor(it.provider, it.subscription, now)) ?? null });
	}
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app.', 403);

	if (path === CHECKOUT_API) {
		const order = await readBody(request);
		const plan = order?.plan;
		if (typeof plan !== 'string' || !selling?.plans.includes(plan)) {
			return text('This plan isn’t on sale.', 400);
		}
		// Trevor's pick (2026-12-22), and the app asks before it gets here (core/ages.ts).
		if (!(await isAdult(env, auth.userId))) {
			return text(`Pro is for people ${AGES.pro} or over.`, 403);
		}
		// Only ever from a clear yes: anything else buys the plain price.
		const coversFees = order?.coversFees === true;
		const trial = order?.trial === true;
		if (coversFees && !(await covering(selling, plan))) return text(NO_COVERING, 400);
		if (env.PAYMENT_STARTS && !(await env.PAYMENT_STARTS.limit({ key: auth.userId })).success) {
			return text('Too many attempts. Wait a minute, then try again.', 429);
		}
		const mine = await currentSubscriptions(providers, user, now);
		if (mine.some((each) => pays(each, now))) {
			return text('This account already has a subscription.', 409);
		}
		if (trial) {
			const offer = await trialOffer(env, url, auth.userId, mine, now);
			if (offer !== 'open') return text(NO_TRIAL[offer ?? 'full'], 409);
			const sold = (await selling.offers()).find((each) => each.plan === plan);
			if (sold?.every !== 'month' || !canGive(plan))
				return text('The free trial is of the monthly plan.', 400);
			const { amount, currency, covering } = sold;
			await user.trialAgreed({
				at: now,
				plan,
				amount: coversFees && covering ? covering.total : amount,
				currency,
				firstPayment: trialEnds(now)
			});
		}
		const freeDays = trial ? TRIAL_DAYS : undefined;
		return answer({
			url: await selling.checkout({ accountId: auth.userId, plan, coversFees, freeDays, returnTo })
		});
	}
	if (path === COVER_FEES_API) {
		const coversFees = (await readBody(request))?.coversFees;
		if (typeof coversFees !== 'boolean') return text('Say whether to cover the fees.', 400);
		const it = await paying();
		if (!it) return text(NO_SUBSCRIPTION, 404);
		const { subscription, provider } = it;
		// Stopping is always possible, wherever they are.
		if (coversFees && !(await covering(provider, subscription.plan))) {
			return text(NO_COVERING, 400);
		}
		await provider.coverFees(subscription.id, coversFees);
		await refresh(provider, subscription.id, () => user);
		return status();
	}
	if (path.startsWith(SHARED_API)) {
		const mine = await currentSubscriptions(providers, user, now);
		return (await changeShared(request, env, path, auth.userId, mine, now)) ?? status();
	}
	if (path === CANCEL_API) {
		await stopRenewing(providers, user);
		return status();
	}
	if (path === REFUND_API) {
		const back = (await readBody(request))?.back;
		if (typeof back !== 'number') return text('Say how much to refund.', 400);
		const it = await paying();
		if (!it) return text(NO_SUBSCRIPTION, 404);
		const done = await refundAndEnd(it.provider, it.subscription, user, back, now);
		if (done && isSupport(it.subscription.plan))
			await creditAfterRefund(env, providers, auth.userId, now);
		return done ? status() : text('The amount has changed. Check it again.', 409);
	}
	if (path === MANAGE_API) {
		// Cards, receipts and the billing address are for the account's owner alone.
		const first = proveFirst(auth);
		if (first) return first;
		const newest = newestOf(await currentSubscriptions(providers, user, now), now);
		const provider = providers.find(({ id }) => id === newest?.provider);
		if (!newest?.customerId || !provider?.managePage) return text('Nothing to manage.', 404);
		return answer({ url: await provider.managePage(newest.customerId, returnTo) });
	}
	return text('Not found', 404);
}

/** The one the account's page is about: one that pays now before any other, then the latest. */
function newestOf(
	subscriptions: readonly KeptSubscription[],
	now: number
): KeptSubscription | undefined {
	return [...subscriptions].sort(
		(a, b) => Number(pays(b, now)) - Number(pays(a, now)) || b.paidUntil - a.paidUntil
	)[0];
}

function statusOf(
	subscriptions: readonly KeptSubscription[],
	providers: readonly PaymentProvider[],
	plans: readonly PlanOffer[],
	now: number
): PaymentsStatus {
	const newest = newestOf(subscriptions, now);
	const provider = providers.find(({ id }) => id === newest?.provider);
	return {
		subscribed: subscriptions.some((each) => pays(each, now)),
		plans,
		subscription: newest
			? {
					plan: newest.plan,
					state: newest.state,
					paidUntil: newest.paidUntil,
					trial: newest.trial,
					cancels: newest.cancels,
					coversFees: newest.coversFees,
					manageable: Boolean(newest.customerId && provider?.managePage)
				}
			: null
	};
}
