import type { SessionInfo } from '../../src/lib/core/protocol/account/account-protocol.ts';
import { isAdmin, secondStepFor, type AdminsEnv } from '../admins.ts';
import { hasPlan, type PaymentEnv } from '../payments/providers.ts';
import { userStub, type AccountEnv } from './objects.ts';
import type { Authenticated } from './objects/user.ts';

/** What a session's answer says of the account's type: its admin rights, and whether it has Pro. */
export async function accountType(
	env: AccountEnv & AdminsEnv & PaymentEnv,
	url: URL,
	userId: string,
	auth: Authenticated
): Promise<Pick<SessionInfo, 'admin' | 'secondStep' | 'pro'>> {
	const [admin, secondStep, pro] = await Promise.all([
		isAdmin(env, url, auth),
		secondStepFor(env, url, auth),
		hasPlan(env, url, userStub(env, userId))
	]);
	return { admin, ...(secondStep && { secondStep }), pro };
}
