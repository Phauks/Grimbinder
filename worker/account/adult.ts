/** `PUT /api/account/adult`: an account's answer to "Are you 18 or over?", given or taken back. */
import type { UserResponse } from '../../src/lib/core/protocol/account/account-protocol.ts';
import type { BookEnv } from '../friends/routes.ts';
import { lookAgainFor, type ChannelsEnv } from '../voice-channel/look.ts';
import { withGiverNames } from './gift-names.ts';
import { directoryStub, userStub, type AccountEnv } from './objects.ts';
import { fail, json, readBody } from './routes.ts';

export async function setAdult(
	request: Request,
	env: AccountEnv & BookEnv & ChannelsEnv,
	userId: string
): Promise<Response> {
	const adult = (await readBody(request))?.adult;
	if (typeof adult !== 'boolean') return fail(400, 'Bad answer.');
	const user = (await userStub(env, userId).setAdult(adult, Date.now()))!;
	// Ruling questions from the general public are for adults, so taking it back ends them.
	if (!adult) await env.DATA?.closeToPublic(userId);
	// And their picture comes off the Credits page.
	if (!adult) await directoryStub(env)?.setShowcase(userId, false);
	// So does a camera in a group's voice channel.
	if (!adult) await lookAgainFor(env, userId);
	return json({ user: await withGiverNames(env, user) } satisfies UserResponse);
}
