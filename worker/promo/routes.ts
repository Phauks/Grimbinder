/**
 * `/api/codes/*` (src/lib/core/promo/promo.ts): what a code gives, for whoever typed it or opened
 * its link, and using it, for someone signed in. The code is always in the body, never the URL.
 */
import {
	PROMO_LOOK_API,
	PROMO_USE_API,
	readCode,
	type PromoLook,
	type PromoRefusal,
	type PromoRefused,
	type PromoSettings,
	type PromoUsed
} from '../../src/lib/core/promo/promo.ts';
import { shownReward } from '../../src/lib/core/promo/rewards.ts';
import { mailbox } from '../../src/lib/core/payments/trials.ts';
import { emailSender, usedUpEmail } from '../account/email.ts';
import { userStub } from '../account/objects.ts';
import type { Authenticated } from '../account/objects/user.ts';
import { getUser, readBody, sameOriginJson } from '../account/routes.ts';
import { friendGroup } from '../friends/groups.ts';
import { clientAddress, noStore } from '../http.ts';
import { hasPlan } from '../payments/providers.ts';
import { allowed } from '../rate-limits.ts';
import { reportBox } from '../report-box.ts';
import { promoBook } from './api.ts';
import type { KeptUse } from './book.ts';
import { giveAll, type GiveEnv } from './give.ts';

export type PromoEnv = GiveEnv & {
	/** Codes looked up or used, per account, or per address by someone signed out. */
	PROMO_TRIES: RateLimit;
};

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: noStore });
const fail = (status: number, error: string) => json({ error }, status);
const refuse = (refusal: PromoRefusal) => json({ refusal } satisfies PromoRefused, 409);

const shownUse = ({ gives, results }: Pick<KeptUse, 'gives' | 'results'>): PromoUsed => ({
	rewards: gives.map(shownReward),
	results
});

/** Why this person can't use a code that others can. `choice` is the reward they pick, if any. */
async function notFor(
	env: PromoEnv,
	url: URL,
	{ user, userId }: Authenticated & { userId: string },
	settings: PromoSettings,
	choice?: number
): Promise<PromoRefusal | undefined> {
	if (user.suspended) return 'suspended';
	if (settings.who === 'new' && user.createdAt < settings.from) return 'new';
	if (settings.who === 'no-pro' && (await userStub(env, userId).promoState()).hadPro)
		return 'had-pro';
	if (settings.who === 'group') {
		const { code } = settings.group!;
		if (!(await friendGroup(env, code).isMember(userId))) return 'group';
	}
	if (settings.adult && !user.adult) return 'age';
	const theirs = settings.choose ? settings.gives.filter((_, i) => i === choice) : settings.gives;
	const refusesPro = theirs.some((reward) => reward.kind === 'pro' && reward.had === 'refuse');
	return refusesPro && (await hasPlan(env, url, userStub(env, userId))) ? 'pro' : undefined;
}

/** The admins asked to hear when nobody can use a code any more. */
async function tellAdmins(env: PromoEnv, url: URL, name: string): Promise<void> {
	const sender = emailSender(env, url);
	const sent = await Promise.allSettled(
		(await reportBox(env).adminEmails()).map((to) => sender.send(usedUpEmail(to, name)))
	);
	for (const one of sent)
		if (one.status === 'rejected') console.error('codes: an admin was not emailed', one.reason);
}

/** Undefined for other paths. */
export async function handlePromos(
	request: Request,
	env: PromoEnv,
	url: URL,
	ctx: Pick<ExecutionContext, 'waitUntil'>
): Promise<Response | undefined> {
	const uses = url.pathname === PROMO_USE_API;
	if (!uses && url.pathname !== PROMO_LOOK_API) return undefined;
	if (request.method !== 'POST') return fail(405, 'Method not allowed');
	if (!sameOriginJson(request, url)) return fail(403, 'This request must come from the app.');
	const book = promoBook(env);
	if (!book) return fail(503, 'This site has no codes.');
	const auth = await getUser(request, env);
	if (uses && !auth) return fail(401, 'Sign in first.');
	if (!(await allowed(env, env.PROMO_TRIES, auth?.userId ?? clientAddress(request))))
		return uses ? refuse('slow') : json({ refusal: 'slow' } satisfies PromoLook);

	const body = await readBody(request, 1000);
	const code = readCode(body?.code);
	const now = Date.now();
	const person = auth && { account: auth.userId, mailbox: mailbox(auth.user.email) };
	const found = code === undefined ? 'unknown' : await book.look(code, now, person);
	if (typeof found === 'string')
		return uses ? refuse(found) : json({ refusal: found } satisfies PromoLook);

	const { settings, mine } = found;
	const choice = typeof body?.choice === 'number' ? body.choice : undefined;
	const refusal =
		found.refusal ?? (auth && !mine ? await notFor(env, url, auth, settings, choice) : undefined);
	if (!uses) {
		const { words, gives, choose, from } = settings;
		return json({
			gift: { words, rewards: gives.map(shownReward), choose, from },
			...(refusal && { refusal }),
			...(mine && { mine: shownUse(mine) })
		} satisfies PromoLook);
	}
	if (refusal) return refuse(refusal);
	const claimed = await book.claim(code!, person!, choice, now);
	if (!claimed.ok) return refuse(claimed.refusal);
	const { use, name, ranOut } = claimed;
	const waitUntil = (work: Promise<unknown>) => ctx.waitUntil(work);
	const results = await giveAll(use, {
		env,
		url,
		account: auth!.userId,
		use: use.id,
		name,
		now,
		waitUntil
	});
	await book.settle(use.id, results);
	if (ranOut) waitUntil(tellAdmins(env, url, name));
	return json(shownUse({ gives: use.gives, results }));
}
