/** Giving an account its username, for sign-up and Change username (routes.ts). */
import {
	normaliseUsername,
	USERNAME_MAX,
	USERNAME_MIN,
	usernameKey,
	type AccountUser as AccountUserProfile,
	type UserResponse
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import { refuseWords } from '../stopped-words.ts';
import { workshop } from '../workshop-api.ts';
import { withGiverNames } from './gift-names.ts';
import { nameStub, userStub, type AccountEnv, type Authenticated } from './objects.ts';
import { NAME_HELD_MS } from './objects/old-names.ts';
import { fail, json, readBody } from './routes.ts';

/** Why a username can't be had whoever asks; undefined when it is only a question of being free. */
export function refuseUsername(name: string | undefined): Response | undefined {
	if (name) return refuseWords(name);
	const rule = `A username is ${USERNAME_MIN} to ${USERNAME_MAX} letters A-Z, digits, dots, dashes or underscores.`;
	return fail(400, rule);
}

export const usernameTaken = (): Response => fail(409, 'That username is taken.');

/** `PUT /api/account/username`. */
export async function setUsername(
	request: Request,
	env: Parameters<typeof withGiverNames>[0],
	auth: Authenticated & { userId: string }
): Promise<Response> {
	const name = normaliseUsername((await readBody(request))?.username);
	const refused = refuseUsername(name);
	if (!name || refused) return refused!;
	const user = await claimUsername(env, auth.userId, name, auth.user.username);
	// Its places in the Workshop, and its links from credits, take the new one at once.
	if (user) await workshop(env)?.renamed(auth.userId, name);
	return user
		? json({ user: await withGiverNames(env, user) } satisfies UserResponse)
		: usernameTaken();
}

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
