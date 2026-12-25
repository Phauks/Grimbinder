/** Giving an account its username, for sign-up and Change username (routes.ts). */
import {
	usernameKey,
	type AccountUser as AccountUserProfile
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import { nameStub, userStub, type AccountEnv } from './objects.ts';
import { NAME_HELD_MS } from './objects/old-names.ts';

/** Claims a username for an account, and keeps its old one for it a while. Undefined when it is taken. */
export async function claimUsername(
	env: AccountEnv,
	userId: string,
	name: string,
	old: string | null
): Promise<AccountUserProfile | undefined> {
	const key = usernameKey(name);
	const oldKey = old === null ? undefined : usernameKey(old);
	if (key !== oldKey && !(await nameStub(env, key).claim(userId))) return undefined;
	const changed = await userStub(env, userId).setUsername(name);
	if (old !== null && oldKey !== undefined && oldKey !== key) {
		// Kept for them a while, so nobody else can pass for them under it.
		const now = Date.now();
		const extra = await userStub(env, userId).keepOldName(old, now);
		await nameStub(env, oldKey).hold(userId, now + NAME_HELD_MS);
		for (const name of extra) await nameStub(env, usernameKey(name)).release(userId);
	}
	return changed.user;
}
