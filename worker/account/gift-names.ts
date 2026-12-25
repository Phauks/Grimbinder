import type { AccountUser } from '../../src/lib/features/account/account-protocol.ts';
import { userStub, type AccountEnv } from './objects.ts';

type FromFriends = Pick<AccountUser, 'given' | 'gift' | 'notices'>;

/** Something kept `from` a friend's account id, with the username they have now instead. */
export async function withGiverName<G extends object>(env: AccountEnv, it: G): Promise<G> {
	if (!('from' in it) || typeof it.from !== 'string' || !it.from) return it;
	return { ...it, from: (await userStub(env, it.from).profile())?.username ?? '' };
}

/**
 * An account as it is sent out, with the username each friend who gave it Pro has now. Its own
 * storage keeps only their account id, so a name someone changed or deleted never lingers with
 * anyone else.
 */
export async function withGiverNames<T extends FromFriends>(env: AccountEnv, user: T): Promise<T> {
	const { given, gift, notices } = user;
	const nameOf = async (id: string) => id && ((await userStub(env, id).profile())?.username ?? '');
	const named = async <G extends object>(it: G): Promise<G> =>
		'from' in it && typeof it.from === 'string' ? { ...it, from: await nameOf(it.from) } : it;
	if (![given, gift, ...(notices ?? [])].some((it) => it && 'from' in it)) return user;
	return {
		...user,
		...(given && { given: await named(given) }),
		...(gift && { gift: await named(gift) }),
		...(notices && { notices: await Promise.all(notices.map(named)) })
	};
}
