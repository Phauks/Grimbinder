/**
 * `/api/payments/credits`: the names Supporters show on the Credits page (plan M196). Each is its
 * owner's own choice, typed by them and off at first. It stays once they stop giving, as thanks,
 * until they take it off, have their money back or delete their account.
 */
import {
	CREDITS_API,
	CREDITS_NAME_API,
	type CreditsNames,
	type CreditsNameStatus
} from '../../src/lib/core/payments/payments-api.ts';
import type { PaymentProvider } from '../../src/lib/core/payments/payment-provider.ts';
import { creditsName, isSupport } from '../../src/lib/core/payments/support.ts';
import { directoryStub, userStub } from '../account/objects.ts';
import { readBody } from '../account/routes.ts';
import { noStore, text } from '../http.ts';
import { refuseWords } from '../stopped-words.ts';
import { gaveOnce, planMark, supports } from './plan-mark.ts';
import type { PaymentRoutesEnv } from './routes.ts';

/** Everyone's names; undefined for any other request. */
export async function publicCredits(
	request: Request,
	env: PaymentRoutesEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== CREDITS_API) return undefined;
	if (request.method !== 'GET') return text('Method not allowed', 405);
	const names = (await directoryStub(env)?.credits()) ?? [];
	names.sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
	return Response.json({ names } satisfies CreditsNames, { headers: noStore });
}

/** The signed-in account's own name; undefined for any other path. */
export async function handleCreditsName(
	request: Request,
	env: PaymentRoutesEnv,
	url: URL,
	providers: readonly PaymentProvider[],
	accountId: string,
	now: number
): Promise<Response | undefined> {
	const directory = directoryStub(env);
	if (url.pathname !== CREDITS_NAME_API || !directory) return undefined;
	const raw = request.method === 'POST' ? (await readBody(request))?.name : undefined;
	// Taking it off is always possible, and waits for nothing else.
	if (raw === null) await directory.setCredit(accountId, null);
	const able = await supports(env, providers, accountId, now);
	if (request.method === 'POST' && raw !== null) {
		const name = creditsName(raw);
		if (name === null) return text('Type a name.', 400);
		if (!able) return text('Only people who support the app can be on the Credits page.', 403);
		if ((await userStub(env, accountId).profile())?.suspended) {
			return text('Your account is suspended, so you can’t be on the Credits page.', 403);
		}
		const refused = refuseWords(name);
		if (refused) return refused;
		await directory.setCredit(accountId, name);
	}
	const mark = await planMark(env, url, accountId);
	const answer: CreditsNameStatus = {
		name: await directory.credit(accountId),
		supports: able,
		...(mark ? { mark } : {})
	};
	return Response.json(answer, { headers: noStore });
}

/** Their money went back: the name goes too, unless something else they gave still counts. */
export async function creditAfterRefund(
	env: PaymentRoutesEnv,
	providers: readonly PaymentProvider[],
	accountId: string,
	now: number
): Promise<void> {
	if (await supports(env, providers, accountId, now)) return;
	await directoryStub(env)?.setCredit(accountId, null);
}

/**
 * The same for a monthly payment that went back outside the app: a refund we sent from the payment
 * company's own site, or one the bank is deciding on. The subscription may go on, so its owner can
 * put the name back.
 */
export async function creditAfterMoneyBack(
	env: PaymentRoutesEnv,
	provider: PaymentProvider,
	paymentId: string
): Promise<void> {
	const id = await provider.subscriptionOf(paymentId);
	const sold = id && (await provider.find(id));
	if (!sold || !sold.accountId || !isSupport(sold.plan)) return;
	const last = await provider.lastPayment(sold.id);
	if (!last || last.refunded < last.paid) return;
	// What they gave once, and kept that way, still counts.
	if (await gaveOnce(env, sold.accountId)) return;
	await directoryStub(env)?.setCredit(sold.accountId, null);
}
