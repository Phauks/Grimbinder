import type { SessionInfo } from '../../src/lib/features/account/account-protocol.ts';
import { isAdmin, type AdminsEnv } from '../admins.ts';
import { paysNow, type PaymentEnv } from '../payments/providers.ts';
import { userStub, type AccountEnv } from './objects.ts';

/** What the account is, beside its details: an admin or not, with Pro or not. */
export async function accountType(
	env: AccountEnv & AdminsEnv & PaymentEnv,
	url: URL,
	userId: string,
	email: string
): Promise<Pick<SessionInfo, 'admin' | 'pro'>> {
	const [admin, pro] = await Promise.all([
		isAdmin(env, url, email),
		paysNow(env, url, userStub(env, userId))
	]);
	return { admin, pro };
}
