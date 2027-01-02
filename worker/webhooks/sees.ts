/** Whether an account may still see what a webhook is about to say, asked as each message goes. */
import type { WebhookIds } from '../../src/lib/core/protocol/account/webhooks.ts';
import type { FriendsEnv } from '../friends/routes.ts';
import { livePost, type NewsEnv } from '../news/routes.ts';
import { scheduledGame, seesPeople } from '../schedule-routes.ts';
import { workshop } from '../workshop-api.ts';

export async function stillSees(
	env: FriendsEnv & NewsEnv,
	account: string,
	ids: WebhookIds
): Promise<boolean> {
	if ('game' in ids) {
		const record = await scheduledGame(env, ids.game)?.get(Date.now());
		return !!record && (await seesPeople(env, record, account));
	}
	if ('item' in ids) {
		const shop = workshop(env);
		return (
			!!(await shop?.worksOn(account, ids.item)) &&
			!!(await shop?.issue(ids.item, ids.issue, account))
		);
	}
	return 'post' in ids && !!(await livePost(env, ids.post));
}
