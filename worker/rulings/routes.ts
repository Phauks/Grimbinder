/**
 * `/api/rulings` (rulings-protocol.ts): checks who is asking and that the game's room is theirs to
 * run, hands the request to the shared data Worker, where the questions are (rulings.ts), then
 * tells the open apps of everyone it concerns and notifies the devices that asked for it.
 */
import { rulingPushMessage, RULING_PUSH_TTL_SECONDS } from '../../src/lib/core/sync/invite-push.ts';
import { normaliseRoomCode } from '../../src/lib/core/sync/room-code.ts';
import {
	isRulingAction,
	type RulingAction,
	MAX_BOARD,
	RULINGS_API
} from '../../src/lib/core/protocol/rulings/rulings-protocol.ts';
import { getUser, readBody, sameOriginJson } from '../account/routes.ts';
import { isSuspended, userStub } from '../account/objects.ts';
import { fail, friendBook, json, type FriendsEnv } from '../friends/routes.ts';
import { tellAll, type MessagesRoutesEnv } from '../messages/lines.ts';
import { lookAgainFor } from '../voice-channel/look.ts';
import { pushToPhones, type PushTarget } from '../push.ts';
import type { RulingPushes, RulingRoom } from './rulings.ts';
import { refuseWords } from '../stopped-words.ts';

export type RulingsRoutesEnv = MessagesRoutesEnv & FriendsEnv;

/** The board is JSON inside JSON, so its quotes take twice the room. */
const MAX_BODY = 2 * MAX_BOARD + 16_384;

/** What a suspended account can't do; it still reads, settles and deletes its own. */
const WRITES: readonly RulingAction[] = ['ask', 'ask-more', 'answer'];

/** The room a request names; `refused` when it isn't one this account tells the game of. */
async function roomIn(
	env: RulingsRoutesEnv,
	account: string,
	value: unknown
): Promise<RulingRoom | 'refused' | undefined> {
	if (value === undefined || value === null) return undefined;
	const code = typeof value === 'string' ? normaliseRoomCode(value) : undefined;
	if (!code) return 'refused';
	const accounts = await env.ROOMS.get(env.ROOMS.idFromName(code)).rulingRoom(account);
	return accounts ? { code, accounts } : 'refused';
}

/** Notifies each one's devices, and forgets those the push service says are gone. */
async function pushQuestion(
	env: RulingsRoutesEnv,
	from: string,
	{ to, game, strangers }: RulingPushes
): Promise<void> {
	if (!to.length && !strangers.length) return;
	const sender = await userStub(env, from).profile();
	const named = rulingPushMessage(sender?.username ?? null, game);
	const unnamed = rulingPushMessage(null, '');
	await Promise.allSettled(
		[
			...to.map((push) => ({ ...push, message: named })),
			...strangers.map((push) => ({ ...push, message: unnamed }))
		].map(async ({ account, devices, message }) => {
			const targets = devices.map((device): PushTarget => [device.endpoint, device, account]);
			const gone = await pushToPhones(env, targets, message, RULING_PUSH_TTL_SECONDS);
			if (gone.length) await friendBook(env, account).dropPushDevices(gone, 'rulings');
		})
	);
}

/** Handles `/api/rulings` and below. Undefined for any other path. */
export async function handleRulings(
	request: Request,
	env: RulingsRoutesEnv,
	url: URL,
	later: (work: Promise<unknown>) => void
): Promise<Response | undefined> {
	const path = url.pathname;
	if (path !== RULINGS_API && !path.startsWith(`${RULINGS_API}/`)) return undefined;
	if (request.method !== 'GET' && !sameOriginJson(request, url)) {
		return fail(403, 'This request must come from the app.');
	}
	const auth = await getUser(request, env);
	if (!auth) return fail(401, 'Sign in first.');
	const action = path.slice(RULINGS_API.length + 1);
	const listing = path === RULINGS_API && request.method === 'GET';
	if (!listing && !(request.method === 'POST' && isRulingAction(action))) {
		return fail(404, 'Not found');
	}
	const unavailable = () => fail(503, 'Not available yet. Try again later.');
	if (!env.DATA) return unavailable();
	try {
		if (!isRulingAction(action)) return json(await env.DATA.listRulings(auth.userId));
		if (WRITES.includes(action) && (await isSuspended(env, auth.userId))) {
			return fail(403, 'Your account is suspended, so you can’t ask for or answer rulings.');
		}
		const { room: named, ...body } = (await readBody(request, MAX_BODY)) ?? {};
		const room = await roomIn(env, auth.userId, named);
		if (room === 'refused') return fail(404, 'Not found');
		const refused = refuseWords(body.question, body.why);
		if (refused) return refused;
		const answer = await env.DATA.runRulings(auth.userId, action, body, room);
		if (!answer.ok) return fail(answer.status, answer.error);
		if (answer.tell) later(tellAll(env, answer.tell));
		if (action === 'block') later(lookAgainFor(env, auth.userId));
		if (answer.push) later(pushQuestion(env, auth.userId, answer.push));
		return json(answer.body);
	} catch (e) {
		// Also while the shared data Worker is older than this app.
		console.error('Rulings', e);
		return unavailable();
	}
}
