/**
 * `/api/payments/gifts`: buying Pro for a friend, or for whoever has an email or a link
 * (open-gifts.ts), supporting the app once, what the account bought, and having one back
 * (src/lib/core/payments/gifts.ts). Off, with the rest of payments, until a provider is set up.
 */
import { AGES } from '../../src/lib/core/ages.ts';
import {
	canTakeBack,
	settleGift,
	takeBackGift,
	type GiftStore,
	type GiftStores,
	type KeptGift
} from '../../src/lib/core/payments/gifts.ts';
import type {
	GiftOrder,
	PaymentProvider,
	PlanOffer
} from '../../src/lib/core/payments/payment-provider.ts';
import {
	GIFT_FOR_MAX,
	GIFT_MESSAGE_MAX,
	GIFT_WAYS,
	hasLink,
	OPEN_GIFT,
	readGiftText,
	type GiftWay
} from '../../src/lib/core/payments/open-gifts.ts';
import {
	cleanEmail,
	normaliseEmail
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import { canSupportWith, isSupport, supportMonths } from '../../src/lib/core/payments/support.ts';
import {
	GAVE_HASH,
	GAVE_LINK_HASH,
	GIFT_REFUND_API,
	GIFT_SEND_API,
	GIFTS_API,
	SUPPORT_API,
	THANKS_HASH,
	type GiftsStatus,
	type PaymentsPage
} from '../../src/lib/core/payments/payments-api.ts';
import { randomToken } from '../account/crypto.ts';
import { emailSender } from '../account/email.ts';
import { giftNames } from '../account/gift-names.ts';
import { emailStub, userStub } from '../account/objects.ts';
import { readBody } from '../account/routes.ts';
import { friendBook } from '../friends/routes.ts';
import { noStore, text } from '../http.ts';
import { reportBox } from '../report-box.ts';
import { refuseWords } from '../stopped-words.ts';
import { creditAfterRefund } from './credits.ts';
import { giftEmail } from './gift-email.ts';
import { openGiftsIn, shownOpenGift, type OpenGift } from './open-gifts.ts';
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

const storesOf = (env: PaymentRoutesEnv): GiftStores => ({
	storeOf: storeOf(env),
	open: openGiftsIn(reportBox(env)),
	leftOver: (order) => reportBox(env).giftLeftOver(order)
});

/** Whether the address is that of an account which blocked the buyer, or which they blocked. */
async function blockedFrom(
	env: PaymentRoutesEnv,
	{ giverId, forWhom }: OpenGift
): Promise<boolean> {
	const email = normaliseEmail(forWhom);
	const owner = email && (await emailStub(env, email).ownerId());
	return !!owner && (await friendBook(env, giverId).apart()).includes(owner);
}

/** Emails a gift by its order. False when it may not go, or couldn't: its buyer sees that. */
async function sendGift(
	env: PaymentRoutesEnv,
	url: URL,
	order: string,
	first: boolean
): Promise<boolean> {
	const box = reportBox(env);
	const gift = await box.takeGiftEmail(order, first);
	if (!gift) return false;
	// Blocked either way, it says neither who nor what they wrote, as its page does. The buyer isn't
	// told, or they would learn whose address it is.
	const known = !(await blockedFrom(env, gift));
	const from = (known && (await userStub(env, gift.giverId).profile())?.username) || '';
	const shown = known ? gift : { ...gift, message: '' };
	try {
		await emailSender(env, url).send(giftEmail(shown, from, url.origin));
	} catch {
		// The error itself may name the address.
		console.error('gifts: an email could not be sent, order', order);
		return false;
	}
	await box.giftEmailSent(order);
	return true;
}

/** A provider says something happened to a gift: both accounts follow, and the friend is told. */
export async function takeGiftNotice(
	env: PaymentRoutesEnv,
	url: URL,
	provider: PaymentProvider,
	id: string
): Promise<void> {
	const settled = await settleGift(provider, id, storesOf(env));
	if (!settled) return;
	const { gift, order } = settled;
	if (gift.toId === OPEN_GIFT) {
		await sendGift(env, url, order, true);
		return;
	}
	const friend = userStub(env, gift.toId);
	if (gift.refunded >= gift.paid && (await friend.giftsGiven()).some((own) => own.id === id))
		await creditAfterRefund(env, paymentProviders(env, url), gift.toId, Date.now());
	if (!(await friend.profile())) return;
	// It starts now unless they have Pro already, so what they are told says when it ends.
	await hasPlan(env, url, friend);
	const box = reportBox(env);
	await friend.gift({ tell: id, message: await box.friendMessage(order), now: Date.now() });
	await box.dropFriendMessage(order);
}

const TOO_MANY = 'Too many attempts. Wait a minute, then try again.';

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
		const [plans, given, open] = await Promise.all([
			offers(),
			mine.giftsGiven(),
			reportBox(env).openGiftsFrom(accountId)
		]);
		const byPayment = new Map(open.map((gift) => [gift.payment, gift]));
		const shown = given.filter(({ provider }) => providers.some(({ id }) => id === provider));
		const names = await giftNames(
			env,
			accountId,
			shown.map((gift) => userOf(gift, byPayment))
		);
		const answer: GiftsStatus = {
			plans,
			given: shown.map((gift) =>
				gift.toId === accountId
					? { ...shownGift(gift, '', now), support: true as const }
					: shownGift(gift, names.get(userOf(gift, byPayment))!, now, byPayment.get(gift.id))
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
		if (!(await takeBackGift(provider, gift.id, accountId, storesOf(env), now))) {
			return text('This gift can’t be refunded any more.', 409);
		}
		if (gift.toId === accountId) await creditAfterRefund(env, providers, accountId, now);
		return status();
	}
	const starts = async () =>
		!env.PAYMENT_STARTS || (await env.PAYMENT_STARTS.limit({ key: accountId })).success;
	const me = await mine.profile();
	if (path === GIFT_SEND_API) {
		const gift = (await reportBox(env).openGiftsFrom(accountId)).find(
			({ payment }) => payment === body?.id
		);
		if (!gift) return text('We couldn’t find this gift.', 404);
		if (me?.suspended) return text('Your account is suspended, so you can’t give Pro.', 403);
		if (!(await starts())) return text(TOO_MANY, 429);
		if (!shownOpenGift(gift, false).canSend) {
			return text('This gift can’t be emailed again. Copy its link instead.', 409);
		}
		if (!(await sendGift(env, url, gift.order, false))) {
			return text('We couldn’t send the email. Try again later.', 502);
		}
		return status();
	}
	/** Starts one payment, for `toId`. */
	const pay = async (
		toId: string,
		what: Pick<GiftOrder, 'plan' | 'coversFees' | 'own'>,
		paid: string,
		from: string,
		open?: { way: GiftWay; forWhom: string; message: string }
	): Promise<Response> => {
		if (!(await starts())) return text(TOO_MANY, 429);
		const order = crypto.randomUUID();
		if (open) {
			const secret = open.way === 'friend' ? null : randomToken();
			await reportBox(env).orderOpenGift({ ...open, order, secret, giverId: accountId, at: now });
		}
		await mine.gift({ order: { id: order, toId }, now });
		const page = await selling!.checkoutGift({
			giverId: accountId,
			order,
			...what,
			// Fixed, so a link can't send anyone who has just paid to another site.
			paidTo: `${url.origin}/account${paid === GAVE_LINK_HASH ? paid + order : paid}`,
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
	const way = GIFT_WAYS.find((each) => each === body?.way);
	if (!way) return text('Choose how to give it.', 400);
	const message = readGiftText(body?.message, GIFT_MESSAGE_MAX);
	const label = readGiftText(body?.for, GIFT_FOR_MAX);
	if (message === undefined || label === undefined) return text('That’s too long.', 400);
	if (hasLink(message)) return text('Leave links out of your message.', 400);
	const refused = refuseWords(message);
	if (refused) return refused;
	const to = body?.to;
	const email = way === 'email' ? cleanEmail(to) : undefined;
	if (way === 'friend') {
		if (typeof to !== 'string' || !(await friendBook(env, accountId).relationTo(to)).friend)
			return text('You can only give Pro to a friend.', 403);
	} else if (way === 'email') {
		if (!email) return text('That doesn’t look like an email address.', 400);
		if (normaliseEmail(email) === normaliseEmail(me.email))
			return text('That’s your own address. Type a friend’s.', 400);
	}
	// Only ever from a clear yes: anything else buys the plain price.
	const coversFees = body?.coversFees === true;
	if (coversFees && !offer.covering) return text('You can’t cover the fees on this plan.', 400);
	const what = { plan: offer.plan, coversFees };
	if (way !== 'friend') {
		const paid = way === 'link' ? GAVE_LINK_HASH : GAVE_HASH;
		return pay(OPEN_GIFT, what, paid, '/plans', { way, forWhom: email ?? label, message });
	}
	// Kept only for what was written with it.
	const said = message ? { way, forWhom: '', message } : undefined;
	return pay(to as string, what, GAVE_HASH, '/plans', said);
}

/** The account that has it; '' for a gift nobody has used yet. */
const userOf = (gift: KeptGift, open: Map<string, OpenGift>): string =>
	gift.toId === OPEN_GIFT ? (open.get(gift.id)?.usedBy ?? '') : gift.toId;

function shownGift(
	gift: KeptGift,
	to: string,
	now: number,
	open?: OpenGift
): GiftsStatus['given'][number] {
	const { id, months, paidAt, paid, currency, refunded } = gift;
	return {
		id,
		to,
		months,
		paidAt,
		paid,
		currency,
		refunded: refunded >= paid,
		back: canTakeBack(gift, now, open?.usedBy === null) ? paid - refunded : undefined,
		...(open && { open: shownOpenGift(open, refunded >= paid) })
	};
}
