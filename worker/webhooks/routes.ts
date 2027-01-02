/**
 * `/api/account/webhooks`: an account's webhooks (core/protocol/account/webhooks.ts), for its
 * signed-in owner only, never a key. Making and changing one need the owner, as a key does
 * (account/confirm-routes.ts).
 */
import {
	readWebhook,
	WEBHOOKS_API,
	type Webhook,
	type WebhooksResponse
} from '../../src/lib/core/protocol/account/webhooks.ts';
import { fail, json, readBody, type Env } from '../account/routes.ts';
import { allowed } from '../rate-limits.ts';
import { logSecurity } from '../security-log.ts';
import { webhookBook } from './tell.ts';

const ONE = new RegExp(`^${WEBHOOKS_API}/([\\w-]{36})(?:/(switch|delete))?$`);
const BAD = 'Check the webhook’s name, address and events.';
const NO_ANSWER = 'The address didn’t answer the check, so nothing was saved.';

export async function handleWebhooks(
	request: Request,
	env: Env,
	url: URL,
	account: string
): Promise<Response | undefined> {
	const { method } = request;
	const book = webhookBook(env, account);
	const all = url.pathname === WEBHOOKS_API;
	if (all && method === 'GET')
		return json({ webhooks: await book.list() } satisfies WebhooksResponse);
	const [, id, action] = ONE.exec(url.pathname) ?? [];
	if (!(all && method === 'POST') && !(id && method === (action ? 'POST' : 'PUT')))
		return undefined;
	if (action === 'delete') {
		if (!(await book.remove(id))) return fail(404, 'This webhook is gone.');
		logSecurity('webhook-deleted', { account });
		return json({ ok: true });
	}
	// Each of these may ask the address, so they can't be used to flood one.
	if (!(await allowed(env, env.SHARE_CREATES, account)))
		return fail(429, 'Too many changes. Wait a minute, then try again.');
	const body = await readBody(request);
	const answer = (result: Webhook | 'missing' | 'no-answer') => {
		if (result === 'missing') return fail(404, 'This webhook is gone.');
		return result === 'no-answer' ? fail(422, NO_ANSWER) : json({ info: result });
	};
	if (action === 'switch') {
		return typeof body?.on === 'boolean' ? answer(await book.turn(id, body.on)) : fail(400, BAD);
	}
	const asked = readWebhook(body, url.hostname);
	if (!asked) return fail(400, BAD);
	if (id) {
		const changed = await book.edit(id, asked);
		if (typeof changed === 'object') logSecurity('webhook-changed', { account });
		return answer(changed);
	}
	const made = await book.add(account, asked, Date.now());
	if (made === 'full') return fail(409, 'You can’t have any more webhooks. Delete one first.');
	if (made === 'no-answer') return fail(422, NO_ANSWER);
	logSecurity('webhook-made', { account });
	return json(made);
}
