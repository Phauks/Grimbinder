/**
 * `/api/payments/gifts`: buying Pro for a friend, supporting the app once, what the account bought, and having one back
 * (src/lib/core/payments/gifts.ts). Off, with the rest of payments, until a provider is set up.
 */
import { AGES } from '../../src/lib/core/ages.ts';
import {
	canTakeBack,
	settleGift,
	takeBackGift,
	type GiftStore,
	type KeptGift
} from '../../src/lib/core/payments/gifts.ts';
import type {
	GiftOrder,
	PaymentProvider,
	PlanOffer
} from '../../src/lib/core/payments/payment-provider.ts';
import { canSupportWith, isSupport, supportMonths } from '../../src/lib/core/payments/support.ts';
import {
	GAVE_HASH,
	GIFT_REFUND_API,
	GIFTS_API,
	SUPPORT_API,
	THANKS_HASH,
	type GiftsStatus,
	type PaymentsPage
} from '../../src/lib/core/payments/payments-api.ts';
import { giftNames } from '../account/gift-names.ts';
import { userStub } from '../account/objects.ts';
import { readBody } from '../account/routes.ts';
import { friendBook } from '../friends/routes.ts';
import { noStore, text } from '../http.ts';
import { reportBox } from '../report-box.ts';
import { creditAfterRefund } from './credits.ts';
import { hasPlan, paymentProviders } from './providers.ts';
import type { PaymentRoutesEnv } from './routes.ts';

const storeOf =
	(env: PaymentRoutesEnv) =>
	(accountId: string): GiftStore => {
		const account = userStub(env, accountId);
		return {
			receiveGift: (gift) => account.gift({ receive: gift, now: Date.now() }),
			endGift: async (id) => void (await account.gift({ end: id, now: Date.now() })),
			giftsGiven: () => account.giftsGiven(),
			giftTo: (id, order) => account.giftTo(id, order),
			keepGiftGiven: async (gave, order) => void (await account.gift({ gave, order }))
		};
	};

const leftOver = (env: PaymentRoutesEnv) => (order: string) => reportBox(env).giftLeftOver(order);

/** A provider says something happened to a gift: both accounts follow, and the friend is told. */
export async function takeGiftNotice(
	env: PaymentRoutesEnv,
	url: URL,
	provider: PaymentProvider,
	id: string
): Promise<void> {
	const gift = await settleGift(provider, id, storeOf(env), leftOver(env));
	if (!gift) return;
	const friend = userStub(env, gift.toId);
	if (gift.refunded >= gift.paid && (await friend.giftsGiven()).some((own) => own.id === id))
		await creditAfterRefund(env, paymentProviders(env, url), gift.toId, Date.now());
	if (!(await friend.profile())) return;
	// It starts now unless they have Pro already, so what they are told says when it ends.
	await hasPlan(env, url, friend);
	await friend.gift({ tell: id, now: Date.now() });
}

/** What `/api/payments` found out about who is asking (routes.ts). */
export interface GiftsAsk {
	accountId: string;
	providers: readonly PaymentProvider[];
	/** The provider this person may buy from now. */
	selling: PaymentProvider | undefined;
	/** They may be asked to cover the fees where they are. */
	mayAsk: boolean;
}

export async function handleGifts(
	request: Request,
	env: PaymentRoutesEnv,
	url: URL,
	{ accountId, providers, selling, mayAsk }: GiftsAsk
): Promise<Response> {
	const mine = userStub(env, accountId);
	const now = Date.now();
	const offers = async (): Promise<PlanOffer[]> =>
		((await selling?.giftOffers()) ?? []).map((offer) =>
			mayAsk ? offer : { ...offer, covering: undefined }
		);
	const status = async () => {
		const [plans, given] = await Promise.all([offers(), mine.giftsGiven()]);
		const shown = given.filter(({ provider }) => providers.some(({ id }) => id === provider));
		const names = await giftNames(
			env,
			accountId,
			shown.map(({ toId }) => toId)
		);
		const answer: GiftsStatus = {
			plans,
			given: shown.map((gift) =>
				gift.toId === accountId
					? { ...shownGift(gift, '', now), support: true as const }
					: shownGift(gift, names.get(gift.toId)!, now)
			)
		};
		return Response.json(answer, { headers: noStore });
	};
	const { pathname: path } = url;

	if (request.method === 'GET') return path === GIFTS_API ? status() : text('Not found', 404);
	const body = await readBody(request);

	if (path === GIFT_REFUND_API) {
		const gift = (await mine.giftsGiven()).find(({ id }) => id === body?.id);
		const provider = providers.find(({ id }) => id === gift?.provider);
		if (!gift || !provider) return text('We couldn’t find this gift.', 404);
		if (!(await takeBackGift(provider, gift.id, accountId, storeOf(env), leftOver(env), now))) {
			return text('This gift can’t be refunded any more.', 409);
		}
		if (gift.toId === accountId) await creditAfterRefund(env, providers, accountId, now);
		return status();
	}
	const me = await mine.profile();
	/** Starts one payment, for `toId`. */
	const pay = async (
		toId: string,
		what: Pick<GiftOrder, 'plan' | 'coversFees' | 'own'>,
		paid: string,
		from: string
	): Promise<Response> => {
		if (env.PAYMENT_STARTS && !(await env.PAYMENT_STARTS.limit({ key: accountId })).success) {
			return text('Too many attempts. Wait a minute, then try again.', 429);
		}
		const order = crypto.randomUUID();
		await mine.gift({ order: { id: order, toId }, now });
		const page = await selling!.checkoutGift({
			giverId: accountId,
			order,
			...what,
			// Fixed, so a link can't send anyone who has just paid to another site.
			paidTo: `${url.origin}/account${paid}`,
			returnTo: `${url.origin}${from}`
		});
		return Response.json({ url: page } satisfies PaymentsPage, { headers: noStore });
	};

	if (path === SUPPORT_API) {
		// Sold as the plans that support the app monthly are, so only where those are set up.
		const plan = selling?.plans.find(isSupport);
		const amount = body?.amount;
		if (!plan) return text('You can’t support the app here yet.', 400);
		if (!canSupportWith(amount)) return text('Choose another amount.', 400);
		if (!me?.adult) return text(`Pro is for people ${AGES.pro} or over.`, 403);
		const own = { amount, months: supportMonths(amount) };
		return pay(accountId, { plan, coversFees: false, own }, THANKS_HASH, '/support-us');
	}
	if (path !== GIFTS_API) return text('Not found', 404);

	const plan = body?.plan;
	const offer = (await offers()).find((each) => each.plan === plan);
	if (!selling || !offer) return text('This plan isn’t on sale.', 400);
	if (!me?.adult) return text(`Pro is for people ${AGES.pro} or over.`, 403);
	if (me.suspended) return text('Your account is suspended, so you can’t give Pro.', 403);
	const toId = body?.to;
	if (typeof toId !== 'string' || !(await friendBook(env, accountId).relationTo(toId)).friend) {
		return text('You can only give Pro to a friend.', 403);
	}
	// Only ever from a clear yes: anything else buys the plain price.
	const coversFees = body?.coversFees === true;
	if (coversFees && !offer.covering) return text('You can’t cover the fees on this plan.', 400);
	return pay(toId, { plan: offer.plan, coversFees }, GAVE_HASH, '/plans');
}

function shownGift(gift: KeptGift, to: string, now: number): GiftsStatus['given'][number] {
	const { id, months, paidAt, paid, currency, refunded } = gift;
	return {
		id,
		to,
		months,
		paidAt,
		paid,
		currency,
		refunded: refunded >= paid,
		back: canTakeBack(gift, now) ? paid - refunded : undefined
	};
}
