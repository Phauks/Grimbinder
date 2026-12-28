/**
 * `/api/payments/credits`: who the Credits page shows (plan M196). A Supporter's name is their own
 * choice, typed by them and off at first. It stays once they stop giving, as thanks, until they
 * take it off, have their money back or delete their account.
 *
 * A profile picture is a second choice, off at first too, for a Supporter or a Pro member who is
 * 18 or over (Trevor, 2026-12-28). By a Supporter's name it stays as long as the name does;
 * without a name it shows among the Pro members, and only while they have Pro. It shows only
 * once the picture check has passed it. Until Support opens, only admins are answered.
 */
import {
	CREDITS_API,
	CREDITS_NAME_API,
	CREDITS_PICTURE_API,
	type CreditsNameStatus,
	type CreditsShown
} from '../../src/lib/core/payments/payments-api.ts';
import type { PaymentProvider } from '../../src/lib/core/payments/payment-provider.ts';
import { creditsName, isSupport, SUPPORT_OPEN } from '../../src/lib/core/payments/support.ts';
import { AGES } from '../../src/lib/core/ages.ts';
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';
import { directoryStub, isAdult, userStub } from '../account/objects.ts';
import { getUser, readBody } from '../account/routes.ts';
import { isAdmin } from '../admins.ts';
import { pictureResponse } from '../friends/looks.ts';
import { noStore, text } from '../http.ts';
import { passedState } from '../pictures/state.ts';
import { tellOwner } from '../pictures/tell-owner.ts';
import { refuseWords } from '../stopped-words.ts';
import { gaveOnce, planMark, supports } from './plan-mark.ts';
import { keptPlan, planOf } from './providers.ts';
import type { PaymentRoutesEnv } from './routes.ts';

/** The most pictures a page asks about: each takes a few reads of its account. */
const MOST_SUPPORTER_PICTURES = 100;
const MOST_PRO_PICTURES = 40;

/**
 * The revision of the account's picture while the page may show it: it has one, its owner is 18
 * or over and not suspended, and, for one with no name there, has Pro now.
 */
async function shownRev(
	env: PaymentRoutesEnv,
	url: URL,
	accountId: string,
	named: boolean
): Promise<number | undefined> {
	const user = userStub(env, accountId);
	const { picture, adult } = await user.look();
	if (picture === undefined || !adult) return undefined;
	if ((await user.profile())?.suspended) return undefined;
	if (!named && (await keptPlan(env, url, user)) !== 'pro') return undefined;
	return picture;
}

const shuffled = <T>(list: readonly T[]): T[] =>
	list
		.map((each) => ({ each, at: Math.random() }))
		.sort((a, b) => a.at - b.at)
		.map(({ each }) => each);

async function shown(env: PaymentRoutesEnv, url: URL): Promise<CreditsShown> {
	const rows = (await directoryStub(env)?.credits()) ?? [];
	const link = async (id: string, key: string, named: boolean): Promise<string | undefined> => {
		// One account that can't be read costs its picture, not the page.
		const rev = await shownRev(env, url, id, named).catch(() => undefined);
		return rev === undefined ? undefined : `${CREDITS_PICTURE_API}/${key}/${rev}`;
	};
	const named = rows
		.flatMap(({ id, name, key }) => (name === undefined ? [] : [{ id, name, key }]))
		.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
	let asked = 0;
	const supporters = await Promise.all(
		named.map(async ({ id, name, key }) => {
			if (!key || asked++ >= MOST_SUPPORTER_PICTURES) return { name };
			const picture = await link(id, key, true);
			return picture ? { name, picture } : { name };
		})
	);
	const unnamed = rows.flatMap(({ id, name, key }) =>
		name === undefined && key ? [{ id, key }] : []
	);
	const pro = await Promise.all(
		shuffled(unnamed)
			.slice(0, MOST_PRO_PICTURES)
			.map(({ id, key }) => link(id, key, false))
	);
	return { supporters, pro: pro.filter((each) => each !== undefined) };
}

/** A picture on the page, by its key: only one that the page would list now. */
async function picture(env: PaymentRoutesEnv, url: URL): Promise<Response> {
	const [key, rev, ...rest] = url.pathname.slice(CREDITS_PICTURE_API.length + 1).split('/');
	const directory = directoryStub(env);
	const id = !rest.length && key ? await directory?.showcaseOwner(key) : null;
	if (!directory || !id) return text('Not found', 404);
	const named = (await directory.credit(id)) !== null;
	const now = await shownRev(env, url, id, named);
	if (now === undefined || String(now) !== rev) return text('Not found', 404);
	const found = await userStub(env, id).lookPicture(now);
	if (!found) return text('Not found', 404);
	const hash = await sha256Hex(new Uint8Array(found.bytes));
	const state = await passedState(env, found.bytes, hash);
	if (state === 'fine') {
		// Short, so one taken off is soon gone, and no search engine lists it.
		return pictureResponse(found, 'private, max-age=600', { 'X-Robots-Tag': 'noindex' });
	}
	if (state !== null) await tellOwner(env, hash, { account: id }, state);
	// An admin's removal turns the switch off too.
	if (state === 'removed') await directory.setShowcase(id, false);
	return text('Not found', 404);
}

/** Anyone once Support opens, and only admins until then (core/payments/support.ts). */
async function mayRead(request: Request, env: PaymentRoutesEnv, url: URL): Promise<boolean> {
	if (SUPPORT_OPEN) return true;
	const auth = await getUser(request, env);
	return !!auth && (await isAdmin(env, url, auth));
}

/** What the Credits page reads; undefined for any other request. */
export async function publicCredits(
	request: Request,
	env: PaymentRoutesEnv,
	url: URL
): Promise<Response | undefined> {
	const asksPicture = url.pathname.startsWith(`${CREDITS_PICTURE_API}/`);
	if (url.pathname !== CREDITS_API && !asksPicture) return undefined;
	if (request.method !== 'GET') return text('Method not allowed', 405);
	if (!(await mayRead(request, env, url))) return text('Not found', 404);
	if (asksPicture) return picture(env, url);
	return Response.json(await shown(env, url), { headers: noStore });
}

/** The signed-in account's own name and picture; undefined for any other path. */
export async function handleOwnCredits(
	request: Request,
	env: PaymentRoutesEnv,
	url: URL,
	providers: readonly PaymentProvider[],
	accountId: string,
	now: number
): Promise<Response | undefined> {
	const directory = directoryStub(env);
	const forName = url.pathname === CREDITS_NAME_API;
	const forPicture = url.pathname === CREDITS_PICTURE_API && request.method === 'POST';
	if ((!forName && !forPicture) || !directory) return undefined;
	const body = request.method === 'POST' ? await readBody(request) : undefined;
	const offName = forName && body?.name === null;
	const offPicture = forPicture && body?.on === false;
	// Taking either off is always possible, and waits for nothing else.
	if (offName) await directory.setCredit(accountId, null);
	if (offPicture) await directory.setShowcase(accountId, false);
	const able = await supports(env, providers, accountId, now);
	const mayPicture = able || (await planOf(env, url, userStub(env, accountId))) === 'pro';
	if (request.method === 'POST' && !offName && !offPicture) {
		const name = forName ? creditsName(body?.name) : null;
		if (forName && name === null) return text('Type a name.', 400);
		if (forPicture && body?.on !== true) return text('Choose on or off.', 400);
		if (forName && !able) {
			return text('Only people who support the app can be on the Credits page.', 403);
		}
		if (forPicture && !mayPicture) {
			return text('Only Supporters and Pro members can show a picture.', 403);
		}
		if ((await userStub(env, accountId).profile())?.suspended) {
			return text('Your account is suspended, so you can’t be on the Credits page.', 403);
		}
		if (name === null) {
			if (!(await isAdult(env, accountId))) {
				return text(`Showing your picture is for people ${AGES['credits-picture']} or over.`, 403);
			}
			await directory.setShowcase(accountId, true);
		} else {
			const refused = refuseWords(name);
			if (refused) return refused;
			await directory.setCredit(accountId, name);
		}
	}
	const mark = await planMark(env, url, accountId);
	const answer: CreditsNameStatus = {
		name: await directory.credit(accountId),
		supports: able,
		picture: (await directory.showcase(accountId)) !== null,
		mayPicture,
		...(mark ? { mark } : {})
	};
	return Response.json(answer, { headers: noStore });
}

async function takeOff(env: PaymentRoutesEnv, accountId: string): Promise<void> {
	await directoryStub(env)?.setCredit(accountId, null);
	await directoryStub(env)?.setShowcase(accountId, false);
}

/** Their money went back: the name goes too, unless something else they gave still counts. */
export async function creditAfterRefund(
	env: PaymentRoutesEnv,
	providers: readonly PaymentProvider[],
	accountId: string,
	now: number
): Promise<void> {
	if (await supports(env, providers, accountId, now)) return;
	await takeOff(env, accountId);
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
	await takeOff(env, sold.accountId);
}
