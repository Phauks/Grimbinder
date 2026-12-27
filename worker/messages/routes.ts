/**
 * `/api/messages` (messages-protocol.ts): checks who is asking, hands the request to the shared
 * data Worker, where the chats are (messages.ts), and tells the open apps of everyone it
 * concerns (line.ts).
 */
import { MESSAGE_PUSH_TTL_SECONDS } from '../../src/lib/core/sync/message-push.ts';
import {
	MAX_CARD_REQUEST,
	readCard,
	type OpenedCard
} from '../../src/lib/core/protocol/messages/cards-protocol.ts';
import {
	isMessageAction,
	MESSAGES_API,
	MESSAGES_LIVE_API
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { getUser, readBody, sameOriginJson } from '../account/routes.ts';
import type { AccountEnv } from '../account/objects.ts';
import { fail, json, type FriendsEnv } from '../friends/routes.ts';
import { pushToPhones, type PushEnv } from '../push.ts';
import type { AccountLine } from './line.ts';
import type { Tell } from './places.ts';
import type { NewLine } from './push.ts';
import { refuseWords } from '../stopped-words.ts';

export interface MessagesRoutesEnv extends AccountEnv, PushEnv, Pick<FriendsEnv, 'ROOMS'> {
	ACCOUNT_LINES: DurableObjectNamespace<AccountLine>;
}

function lineOf(env: MessagesRoutesEnv, account: string): DurableObjectStub<AccountLine> {
	return env.ACCOUNT_LINES.get(env.ACCOUNT_LINES.idFromName(account));
}

/** Tells the open apps of these accounts; returns the accounts that had one. */
export async function tellAll(env: MessagesRoutesEnv, { to, event }: Tell): Promise<string[]> {
	const accounts = [...new Set(to)];
	const heard = await Promise.allSettled(
		accounts.map((account) => lineOf(env, account).tell(event))
	);
	return accounts.filter((_, i) => {
		const each = heard[i];
		return each.status === 'fulfilled' && each.value;
	});
}

/** Tells open apps of a new line, then pushes it to those who asked for that and have none open. */
async function tellAndPush(env: MessagesRoutesEnv, tell: Tell, line: NewLine): Promise<void> {
	const open = await tellAll(env, tell);
	const to = (await env.DATA?.messagePushDevices(line, open)) ?? [];
	// By number: one device may be on two accounts' lists.
	const all = to.flatMap(([account, devices]) => devices.map((device) => ({ account, device })));
	const gone = await pushToPhones(
		env,
		all.map(({ account, device }, i) => [String(i), device, account]),
		line.message,
		MESSAGE_PUSH_TTL_SECONDS
	);
	if (!gone.length) return;
	const byAccount = Map.groupBy(
		gone.map((i) => all[Number(i)]),
		({ account }) => account
	);
	await env.DATA?.dropMessagePushDevices(
		[...byAccount].map(([account, each]) => [account, each.map(({ device }) => device.endpoint)])
	);
}

const roomOf = (env: MessagesRoutesEnv, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));

/** An invite is to a live room, from its own Storyteller, as one on Friends is (friends/invites.ts). */
async function mayInvite(env: MessagesRoutesEnv, me: string, sent: unknown): Promise<boolean> {
	const card = readCard(sent);
	return card?.kind !== 'invite' || !!(await roomOf(env, card.target).friendsRoom(me));
}

/** Where a card leads, or that the room it invites to has closed. */
async function whileOpen(env: MessagesRoutesEnv, card: OpenedCard): Promise<OpenedCard> {
	if (!('kind' in card) || card.kind !== 'invite') return card;
	return (await roomOf(env, card.target).friendsView()) ? card : { closed: true };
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
		const sending = action === 'send';
		const body = (await readBody(request, sending ? MAX_CARD_REQUEST : 8192)) ?? {};
		if (sending && !(await mayInvite(env, auth.userId, body.card))) {
			return fail(409, 'Your game doesn’t have an open room.');
		}
		// Of a card, its name alone: a room's code is random letters.
		const refused = refuseWords(body.text, body.name, readCard(body.card)?.title);
		if (refused) return refused;
		const answer = await env.DATA.runMessages(auth.userId, action, body);
		if (!answer.ok) return fail(answer.status, answer.error);
		const { tell, also = [], push } = answer;
		// After the list: that brings the names the line is about.
		const all = async () => {
			if (tell) await tellAll(env, tell);
			for (const each of also) await tellAll(env, each);
		};
		if (tell && push) {
			// The message itself was sent: only the notification is missed.
			later(tellAndPush(env, tell, push).catch((e) => console.error('Message push', e)));
		} else if (tell) later(all());
		if (action === 'open-card') return json(await whileOpen(env, answer.body as OpenedCard));
		return json(answer.body);
	} catch (e) {
		// Also while the shared data Worker is older than this app.
		console.error('Messages', e);
		return unavailable();
	}
}
