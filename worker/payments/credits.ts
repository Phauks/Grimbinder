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
import {
	currentSubscriptions,
	ofProviders,
	pays
} from '../../src/lib/core/payments/subscriptions.ts';
import { creditsName, isSupport } from '../../src/lib/core/payments/support.ts';
import { directoryStub, userStub } from '../account/objects.ts';
import { readBody } from '../account/routes.ts';
import { noStore, text } from '../http.ts';
import { refuseWords } from '../stopped-words.ts';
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

/** Whether the account gives monthly now, or gave once and kept it that way. */
async function supports(
	env: PaymentRoutesEnv,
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

/** The signed-in account's own name; undefined for any other path. */
export async function handleCreditsName(
	request: Request,
	env: PaymentRoutesEnv,
	path: string,
	providers: readonly PaymentProvider[],
	accountId: string,
	now: number
): Promise<Response | undefined> {
	const directory = directoryStub(env);
	if (path !== CREDITS_NAME_API || !directory) return undefined;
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
	const answer: CreditsNameStatus = {
		name: await directory.credit(accountId),
		supports: able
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
