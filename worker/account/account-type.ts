import type { SessionInfo } from '../../src/lib/core/protocol/account/account-protocol.ts';
import { roleRights, type AdminsEnv } from '../admins.ts';
import { hasPlan, type PaymentEnv } from '../payments/providers.ts';
import { userStub, type AccountEnv } from './objects.ts';
import type { Authenticated } from './objects/user.ts';

/** What a session's answer says of the account's type: the rights of its role, and whether it has Pro. */
export async function accountType(
	env: AccountEnv & AdminsEnv & PaymentEnv,
	url: URL,
	userId: string,
	auth: Authenticated
): Promise<Pick<SessionInfo, 'admin' | 'role' | 'moderator' | 'secondStep' | 'pro'>> {
	const [rights, pro] = await Promise.all([
		roleRights(env, url, auth),
		hasPlan(env, url, userStub(env, userId))
	]);
	return { ...rights, pro };
}
