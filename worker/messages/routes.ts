/**
 * `/api/messages` (messages-protocol.ts): checks who is asking, hands the request to the shared
 * data Worker, where the chats are (messages.ts), and tells the open apps of everyone it
 * concerns (line.ts).
 */
import {
	isMessageAction,
	MESSAGES_API,
	MESSAGES_LIVE_API
} from '../../src/lib/features/messages/messages-protocol.ts';
import { getUser, readBody, sameOriginJson } from '../account/routes.ts';
import type { AccountEnv } from '../account/objects.ts';
import { fail, json } from '../friends/routes.ts';
import type { AccountLine } from './line.ts';
import type { Tell } from './messages.ts';

export interface MessagesRoutesEnv extends AccountEnv {
	ACCOUNT_LINES: DurableObjectNamespace<AccountLine>;
}

function lineOf(env: MessagesRoutesEnv, account: string): DurableObjectStub<AccountLine> {
	return env.ACCOUNT_LINES.get(env.ACCOUNT_LINES.idFromName(account));
}

export async function tellAll(env: MessagesRoutesEnv, { to, event }: Tell): Promise<void> {
	await Promise.allSettled([...new Set(to)].map((account) => lineOf(env, account).tell(event)));
}

/** Handles `/api/messages` and below. Undefined for any other path. */
export async function handleMessages(
	request: Request,
	env: MessagesRoutesEnv,
	url: URL,
	later: (work: Promise<unknown>) => void
): Promise<Response | undefined> {
	const path = url.pathname;
	if (path !== MESSAGES_API && !path.startsWith(`${MESSAGES_API}/`)) return undefined;
	const live = path === MESSAGES_LIVE_API;
	// The session cookie goes with any page's request or socket to us: only our own pages may.
	if (live) {
		if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
			return fail(404, 'Not found');
		if (request.headers.get('Origin') !== url.origin) return fail(404, 'Not found');
	} else if (request.method !== 'GET' && !sameOriginJson(request, url)) {
		return fail(403, 'This request must come from the app.');
	}
	const auth = await getUser(request, env);
	if (!auth) return fail(401, 'Sign in first.');
	if (live) return lineOf(env, auth.userId).fetch(request);
	const action = path.slice(MESSAGES_API.length + 1);
	const listing = path === MESSAGES_API && request.method === 'GET';
	if (!listing && !(request.method === 'POST' && isMessageAction(action))) {
		return fail(404, 'Not found');
	}
	const unavailable = () => fail(503, 'Not available yet. Try again later.');
	if (!env.DATA) return unavailable();
	try {
		if (!isMessageAction(action)) return json(await env.DATA.listChats(auth.userId));
		const body = (await readBody(request, 8192)) ?? {};
		const answer = await env.DATA.runMessages(auth.userId, action, body);
		if (!answer.ok) return fail(answer.status, answer.error);
		if (answer.tell) later(tellAll(env, answer.tell));
		return json(answer.body);
	} catch (e) {
		// Also while the shared data Worker is older than this app.
		console.error('Messages', e);
		return unavailable();
	}
}
