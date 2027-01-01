/** `/api/admin/codes` (src/lib/core/promo/promo.ts `PromoAsk`): admins make codes to hand out. */
import {
	ADMIN_PROMO_API,
	readPromoSettings,
	type AdminPromos,
	type PromoDetails,
	type PromoMakeRefusal,
	type PromoSettings
} from '../../src/lib/core/promo/promo.ts';
import type { Reward } from '../../src/lib/core/promo/rewards.ts';
import type { PromoAction } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { getUser, readBody, sameOriginJson } from '../account/routes.ts';
import { isAdmin } from '../admins.ts';
import { friendGroup } from '../friends/groups.ts';
import { describe } from '../friends/routes.ts';
import { noStore, text } from '../http.ts';
import { reportBox } from '../report-box.ts';
import { scheduledGame } from '../schedule-routes.ts';
import { workshop } from '../workshop-api.ts';
import { promoBook } from './api.ts';
import type { GiveEnv } from './give.ts';

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: noStore });
const refuse = (refusal: PromoMakeRefusal) => json({ refusal }, 409);

/** A reward with the name what it gives has now, or why `admin` can't give it. */
async function checked(
	env: GiveEnv,
	admin: string,
	reward: Reward
): Promise<Reward | PromoMakeRefusal> {
	if (reward.kind === 'items') {
		// As anyone sees them: an item only some people may open can't be given to everyone.
		const pages = await Promise.all(reward.items.map(({ id }) => workshop(env)?.page(id)));
		const items = pages.flatMap((page) =>
			page ? [{ id: page.item.id, name: page.item.name }] : []
		);
		return items.length === reward.items.length ? { ...reward, items } : 'item';
	}
	if (reward.kind === 'group') {
		const info = await friendGroup(env, reward.code).info();
		return info?.owner === admin ? { ...reward, name: info.name } : 'group';
	}
	if (reward.kind === 'game') {
		const game = await scheduledGame(env, reward.id)?.get(Date.now());
		const theirs = game && (game.poster === admin || game.host === admin);
		if (!theirs || game.cancelled !== undefined) return 'game';
		return { ...reward, name: game.draft.name, at: game.draft.at };
	}
	return reward;
}

/**
 * Rewards with today's names, or why not, also a survey's (surveys/admin.ts). One given `before`
 * stays as it was, so another admin can change a code that gives a place in someone else's group.
 */
export async function checkedGives(
	env: GiveEnv,
	admin: string,
	gives: readonly Reward[],
	before: readonly Reward[] = []
): Promise<Reward[] | PromoMakeRefusal> {
	const kept = new Set(before.map((reward) => JSON.stringify(reward)));
	const ready: Reward[] = [];
	for (const reward of gives) {
		const next = kept.has(JSON.stringify(reward)) ? reward : await checked(env, admin, reward);
		if (typeof next === 'string') return next;
		ready.push(next);
	}
	return ready;
}

/** The settings with today's names, or why not. */
async function checkedSettings(
	env: GiveEnv,
	admin: string,
	settings: PromoSettings,
	before?: readonly Reward[]
): Promise<PromoSettings | PromoMakeRefusal> {
	const gives = await checkedGives(env, admin, settings.gives, before);
	if (typeof gives === 'string') return gives;
	const { group } = settings;
	if (!group) return { ...settings, gives };
	const info = await friendGroup(env, group.code).info();
	return info ? { ...settings, gives, group: { ...group, name: info.name } } : 'group';
}

export async function handleAdminPromos(
	request: Request,
	env: GiveEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== ADMIN_PROMO_API) return undefined;
	const auth = await getUser(request, env);
	const book = promoBook(env);
	if (!book || !auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);

	const admin = auth.userId;
	const now = Date.now();
	const log = (action: PromoAction, reason: string, more?: { account?: string; count?: number }) =>
		reportBox(env).addLog({ at: now, admin, action, reason, ...more });
	const listed = async (made?: string) =>
		json({ promos: await book.list(), ...(made && { made }) } satisfies AdminPromos);
	const gone = () => text('This code is gone', 404);

	const body = await readBody(request, 40_000);
	const id = typeof body?.id === 'string' ? body.id : '';
	switch (body?.ask) {
		case 'list':
			return listed();
		case 'one': {
			const promo = await book.details(id);
			if (!promo) return gone();
			const ids = [...new Set(promo.uses.flatMap(({ account }) => account ?? []))];
			const people = await describe(
				env,
				ids.map((account) => ({ id: account, at: 0 }))
			);
			const named = new Map(people.map((person) => [person.id, person.username]));
			const uses = promo.uses.map(({ id, account, at, gives, results, given }) => ({
				id,
				at,
				account: account === null ? null : { id: account, username: named.get(account) ?? null },
				collect: gives.flatMap((reward, i) =>
					reward.kind === 'other' && results[i]
						? [{ reward: i, text: reward.text, given: given.includes(i) }]
						: []
				)
			}));
			return json({ ...promo, uses } satisfies PromoDetails);
		}
		case 'make': {
			const settings = readPromoSettings(body.settings);
			if (!settings) return text('Bad request', 400);
			const ready = await checkedSettings(env, admin, settings);
			if (typeof ready === 'string') return refuse(ready);
			const made = await book.make(ready, now);
			await log('code-made', ready.name);
			return listed(made);
		}
		case 'change': {
			const old = (await book.list()).find((promo) => promo.id === id);
			if (!old) return gone();
			const settings = readPromoSettings({ ...(body.settings as object), make: old.settings.make });
			if (!settings) return text('Bad request', 400);
			const ready = await checkedSettings(env, admin, settings, old.settings.gives);
			if (typeof ready === 'string') return refuse(ready);
			if (!(await book.change(id, ready))) return gone();
			await log('code-changed', ready.name);
			return listed();
		}
		case 'switch': {
			const on = body.on === true;
			const name = await book.turn(id, on, now);
			if (name === undefined) return gone();
			await log(on ? 'code-on' : 'code-off', name);
			return listed();
		}
		case 'given': {
			const { use, reward, given } = body;
			if (typeof use !== 'string' || typeof reward !== 'number') return text('Bad request', 400);
			const handed = await book.handedOver(id, use, reward, given === true);
			if (!handed) return gone();
			const { name, account } = handed;
			await log(given === true ? 'code-given' : 'code-not-given', name, account ? { account } : {});
			return listed();
		}
	}
	return text('Bad request', 400);
}
