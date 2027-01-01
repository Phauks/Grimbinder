/**
 * `/api/payments/open-gift`: a gift behind a link (src/lib/core/payments/open-gifts.ts), for
 * whoever opens it. Its secret is always in the body, never the URL.
 */
import {
	OPEN_GIFT_API,
	OPEN_GIFT_USE_API,
	type OpenGiftLook
} from '../../src/lib/core/payments/payments-api.ts';
import { userStub } from '../account/objects.ts';
import { getUser, isKeyRequest, readBody, sameOriginJson } from '../account/routes.ts';
import { friendBook } from '../friends/routes.ts';
import { clientAddress, noStore, text } from '../http.ts';
import { allowed } from '../rate-limits.ts';
import { reportBox } from '../report-box.ts';
import { hasPlan } from './providers.ts';
import type { PaymentRoutesEnv } from './routes.ts';

const answer = (look: OpenGiftLook) => Response.json(look, { headers: noStore });

/** Undefined for any other path. */
export async function handleOpenGift(
	request: Request,
	env: PaymentRoutesEnv,
	url: URL
): Promise<Response | undefined> {
	const uses = url.pathname === OPEN_GIFT_USE_API;
	if (!uses && url.pathname !== OPEN_GIFT_API) return undefined;
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app.', 403);
	const auth = isKeyRequest(request) ? undefined : await getUser(request, env);
	if (uses && !auth) return text('Sign in first.', 401);
	const caller = auth?.userId ?? clientAddress(request);
	if (!(await allowed(env, env.PROMO_TRIES, caller)))
		return text('Too many attempts. Wait a minute, then try again.', 429);

	const secret = (await readBody(request, 1000))?.gift;
	const box = reportBox(env);
	const gift = typeof secret === 'string' ? await box.openGiftBySecret(secret) : undefined;
	if (!gift) return answer({ state: 'unknown' });
	const viewer = auth?.userId;
	const from = await giverName(env, gift.giverId, viewer);
	const { months } = gift;
	const mine = async (account: string) => {
		const until = await userStub(env, account).giftUntil(gift.payment);
		// Over, or paid back.
		if (until !== undefined && until <= Date.now()) return answer({ state: 'used' });
		return answer({ state: 'mine', from: from ?? '', months, ...(until && { until }) });
	};
	if (gift.usedBy !== null) {
		return viewer && gift.usedBy === viewer ? mine(viewer) : answer({ state: 'used' });
	}
	const yours = viewer !== undefined && gift.giverId === viewer;
	if (!uses || !viewer || yours) {
		return answer({
			state: yours ? 'yours' : 'open',
			from: from ?? '',
			// What someone wrote goes with who they are.
			message: from === undefined ? '' : gift.message,
			months
		});
	}
	if (auth.user.suspended)
		return text('Your account is suspended, so you can’t use a gift now.', 403);
	if (!(await box.useOpenGift(gift.secret, viewer))) return answer({ state: 'used' });
	const account = userStub(env, viewer);
	// Stopped before this, the same account's next try goes on from here.
	await account.gift({
		receive: { id: gift.payment, giverId: gift.giverId, months },
		now: Date.now()
	});
	await hasPlan(env, url, account);
	return mine(viewer);
}

/** '' for someone with no username; undefined for one who is gone, or blocked either way. */
async function giverName(
	env: PaymentRoutesEnv,
	giverId: string,
	viewer: string | undefined
): Promise<string | undefined> {
	if (!giverId) return undefined;
	if (viewer && (await friendBook(env, viewer).apart()).includes(giverId)) return undefined;
	const giver = await userStub(env, giverId).profile();
	return giver && (giver.username ?? '');
}
