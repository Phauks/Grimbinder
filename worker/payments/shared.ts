/** `/api/payments/shared`: who shares the plan the account pays for, and leaving a friend's. */
import { peopleOn, sharedNow } from '../../src/lib/core/payments/shared-plan.ts';
import { SHARED_LEAVE_API, type PaymentsStatus } from '../../src/lib/core/payments/payments-api.ts';
import type { KeptSubscription } from '../../src/lib/core/payments/subscriptions.ts';
import { giftNames } from '../account/gift-names.ts';
import { userStub } from '../account/objects.ts';
import { readBody } from '../account/routes.ts';
import { friendBook } from '../friends/routes.ts';
import { addToPlan, followShared, leavePlans, takeOffPlan } from '../friends/shared-plan.ts';
import { text } from '../http.ts';
import type { PaymentRoutesEnv } from './routes.ts';

type Shared = NonNullable<PaymentsStatus['shared']>;

/** The plan the account shares, brought up to date; undefined when it pays for none. */
export async function sharedOf(
	env: PaymentRoutesEnv,
	accountId: string,
	mine: readonly KeptSubscription[],
	now: number
): Promise<Shared | undefined> {
	const on = await followShared(env, accountId, mine, now);
	const paying = sharedNow(mine, now);
	if (!paying) return undefined;
	const ids = on.map(({ id }) => id);
	const names = await giftNames(env, accountId, ids);
	return {
		places: peopleOn(paying.plan) - 1,
		people: ids.map((id) => ({ id, username: names.get(id)! }))
	};
}

/** Undefined once it is done; otherwise why it wasn't. */
export async function changeShared(
	request: Request,
	env: PaymentRoutesEnv,
	path: string,
	accountId: string,
	mine: readonly KeptSubscription[],
	now: number
): Promise<Response | undefined> {
	if (path === SHARED_LEAVE_API) {
		await leavePlans(env, accountId);
		return undefined;
	}
	const body = await readBody(request);
	const id = body?.id;
	if (typeof id !== 'string' || typeof body?.on !== 'boolean') {
		return text('Say who, and whether they’re on your plan.', 400);
	}
	if (!body.on) {
		await takeOffPlan(env, accountId, id);
		return undefined;
	}
	const paying = sharedNow(mine, now);
	if (!paying) return text('Your plan is only for you.', 409);
	if ((await userStub(env, accountId).profile())?.suspended) {
		return text('Your account is suspended, so you can’t share your plan.', 403);
	}
	if (!(await friendBook(env, accountId).relationTo(id)).friend) {
		return text('You can only share your plan with friends.', 403);
	}
	const refused = await addToPlan(env, accountId, id, paying, now);
	if (refused === 'full') return text('Your plan is full.', 409);
	if (refused) {
		return text('You’ve changed the people on your plan too often. Try again in a few weeks.', 429);
	}
	return undefined;
}
