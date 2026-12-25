/** `PUT /api/account/adult`: an account's answer to "Are you 18 or over?", given or taken back. */
import type { UserResponse } from '../../src/lib/core/protocol/account/account-protocol.ts';
import type { BookEnv } from '../friends/routes.ts';
import { withGiverNames } from './gift-names.ts';
import { userStub, type AccountEnv } from './objects.ts';
import { fail, json, readBody } from './routes.ts';

export async function setAdult(
	request: Request,
	env: AccountEnv & BookEnv,
	userId: string
): Promise<Response> {
	const adult = (await readBody(request))?.adult;
	if (typeof adult !== 'boolean') return fail(400, 'Bad answer.');
	const user = (await userStub(env, userId).setAdult(adult, Date.now()))!;
	// Ruling questions from the general public are for adults, so taking it back ends them.
	if (!adult) await env.DATA?.closeToPublic(userId);
	return json({ user: await withGiverNames(env, user) } satisfies UserResponse);
}
