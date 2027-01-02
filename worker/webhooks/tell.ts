/** Telling accounts' webhooks that something changed (book.ts, which sends it). */
import type { WebhookEvent, WebhookIds } from '../../src/lib/core/protocol/account/webhooks.ts';
import type { WebhookBook } from './book.ts';
import type { WebhookNews } from './news-list.ts';

export interface WebhooksEnv {
	WEBHOOK_BOOKS: DurableObjectNamespace<WebhookBook>;
	WEBHOOK_NEWS: DurableObjectNamespace<WebhookNews>;
}

export const webhookBook = (env: WebhooksEnv, account: string): DurableObjectStub<WebhookBook> =>
	env.WEBHOOK_BOOKS.get(env.WEBHOOK_BOOKS.idFromName(account));

export const webhookNews = (env: WebhooksEnv): DurableObjectStub<WebhookNews> =>
	env.WEBHOOK_NEWS.get(env.WEBHOOK_NEWS.idFromName('all'));

/** Passes `event` to the webhooks of `people` that ask for it. One that can't be reached misses it. */
export async function tellWebhooks(
	env: WebhooksEnv,
	people: readonly string[],
	event: WebhookEvent,
	ids: WebhookIds
): Promise<void> {
	await Promise.allSettled(
		[...new Set(people)].map((person) => webhookBook(env, person).tell(event, ids))
	);
}
