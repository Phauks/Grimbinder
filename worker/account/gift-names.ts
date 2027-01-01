import type { AccountUser } from '../../src/lib/core/protocol/account/account-protocol.ts';
import { friendBook, type BookEnv } from '../friends/routes.ts';
import { userStub, type AccountEnv } from './objects.ts';

type FromFriends = Pick<AccountUser, 'id' | 'given' | 'onPlan' | 'gift' | 'notices'>;
type Env = AccountEnv & BookEnv;

/**
 * The username each account has now, as `viewer` may see it: '' once that account is gone, or
 * either of the two has blocked the other, so a gift never lets anyone follow a new name.
 */
async function namesFor(env: Env, viewer: string): Promise<(id: string) => Promise<string>> {
	const apart = await friendBook(env, viewer).apart();
	return async (id) =>
		!id || apart.includes(id) ? '' : ((await userStub(env, id).profile())?.username ?? '');
}

/** `ids` with the username `viewer` may see for each. */
export async function giftNames(
	env: Env,
	viewer: string,
	ids: string[]
): Promise<Map<string, string>> {
	if (!ids.length) return new Map();
	const nameOf = await namesFor(env, viewer);
	return new Map(
		await Promise.all([...new Set(ids)].map(async (id) => [id, await nameOf(id)] as const))
	);
}

/**
 * An account as it is sent out, with the username each friend who gave it Pro has now. Its own
 * storage keeps only their account id, so a name someone changed or deleted never lingers with
 * anyone else. A code's name, which is for admins, is left out.
 */
export async function withGiverNames<T extends FromFriends>(env: Env, user: T): Promise<T> {
	const { onPlan, gift, notices } = user;
	const given = user.given?.fromCode ? { ...user.given, reason: '' } : user.given;
	const from = (it: object | undefined) =>
		it && 'from' in it && typeof it.from === 'string' ? it.from : undefined;
	const ids = [given, onPlan, gift, ...(notices ?? [])].map(from).filter((id) => id !== undefined);
	if (!ids.length) return { ...user, ...(given && { given }) };
	const names = await giftNames(env, user.id, ids);
	const named = <G extends object>(it: G): G => {
		const id = from(it);
		if (id === undefined) return it;
		const name = names.get(id)!;
		// What they wrote goes with their name.
		return { ...it, from: name, ...(!name && 'message' in it && { message: undefined }) };
	};
	return {
		...user,
		...(given && { given: named(given) }),
		...(onPlan && { onPlan: named(onPlan) }),
		...(gift && { gift: named(gift) }),
		...(notices && { notices: notices.map(named) })
	};
}
