/** What the Workshop's routes answer to someone who may not post now. */
import { isSuspended } from './account/objects.ts';
import { fail, type FriendsEnv } from './friends/routes.ts';

export const TOO_MANY = 'Too many attempts. Wait a minute, then try again.';

/**
 * The answer to a suspended account that posts here (Trevor, 2026-12-23): an item, a version, a
 * review, an issue, a reply or an invitation. It still reads, takes its own things down and leaves.
 */
export async function refuseSuspended(
	env: FriendsEnv,
	account: string
): Promise<Response | undefined> {
	return (await isSuspended(env, account))
		? fail(403, 'Your account is suspended, so you can’t post in the Workshop.')
		: undefined;
}
