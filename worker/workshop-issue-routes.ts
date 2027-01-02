import type { WorkshopAction } from '../src/lib/core/protocol/admin/act-protocol.ts';
import {
	type IssueTarget,
	readIssue,
	readReply
} from '../src/lib/core/workshop/workshop-issues.ts';
import {
	getRequester,
	getUser,
	isKeyRequest,
	readBody,
	requesterMayItem
} from './account/routes.ts';
import { isAdmin } from './admins.ts';
import { fail, json } from './friends/routes.ts';
import { allowed } from './rate-limits.ts';
import { refuseWords } from './stopped-words.ts';
import { tellWebhooks } from './webhooks/tell.ts';
import type { WorkshopApi } from './workshop-api.ts';
import { asAdmin } from './workshop-log.ts';
import { refuseSuspended, TOO_MANY } from './workshop-refusals.ts';
import type { WorkshopRoutesEnv } from './workshop-routes.ts';

type SignedIn = NonNullable<Awaited<ReturnType<typeof getUser>>>;

/** Whether an item opens to someone: to an admin always, and with its beta code. */
export const mayOpen = async (
	env: WorkshopRoutesEnv,
	url: URL,
	store: WorkshopApi,
	id: string,
	{ auth, code }: { auth?: SignedIn; code?: string }
): Promise<boolean> =>
	(await store.opens(id, { account: auth?.userId, code })) ||
	(auth !== undefined && (await isAdmin(env, url, auth)));

/**
 * An item's issues. Anyone reads one on an item that opens to them; opening, answering and closing
 * need an account, or a key with Issues, Write (Trevor, 2027-01-01), on the items it reaches.
 * Deleting, and what an admin does to others' issues, stay with a signed-in session.
 */
export async function handleIssue(
	request: Request,
	env: WorkshopRoutesEnv,
	url: URL,
	store: WorkshopApi,
	{ id, n, action }: IssueTarget,
	code?: string
): Promise<Response> {
	const gone = () => fail(404, 'This is no longer in the Workshop.');
	const reads = request.method === 'GET';
	if (reads ? n === undefined || action : request.method !== 'POST') {
		return fail(405, 'Method not allowed');
	}
	const keyed = isKeyRequest(request);
	const session = keyed ? undefined : await getUser(request, env);
	const keyHolder = keyed
		? await getRequester(request, env, reads ? 'workshop.issues:read' : 'workshop.issues:write')
		: undefined;
	const auth = keyHolder && requesterMayItem(keyHolder, id) ? keyHolder : session;
	if (keyed && !reads && (!auth || action === 'remove'))
		return fail(403, 'This key can’t do that.');
	const opens = keyed
		? await store.opens(id, { account: auth?.userId, code })
		: await mayOpen(env, url, store, id, { auth: session, code });
	if (!opens) return gone();
	if (reads) {
		const thread = n === undefined ? undefined : await store.issue(id, n, auth?.userId);
		return thread ? json(thread) : gone();
	}
	if (!auth) return fail(401, 'Sign in first.');
	const { userId, user } = auth;
	const body = await readBody(request);
	/** Tries as this account, then again as an admin if it is one. */
	const orAdmin = async (action: WorkshopAction, change: (admin: boolean) => Promise<boolean>) =>
		(await change(false)) ||
		(session !== undefined &&
			(await isAdmin(env, url, session)) &&
			(await asAdmin(env, store, userId, id, action, () => change(true))));
	const answer = async (number: number) => {
		const thread = await store.issue(id, number, userId);
		return thread ? json(thread) : gone();
	};

	/** The webhooks of who works on the item, but for whoever wrote this. */
	const tellWorkers = async (number: number) => {
		// An older data Worker has no list of them.
		const workers = await store.workers(id).catch(() => []);
		const others = workers.filter((worker) => worker !== userId);
		await tellWebhooks(env, others, 'workshop.issue', { item: id, issue: number });
	};

	if (n === undefined || action === 'reply') {
		if (!user.username) return fail(409, 'Choose a username first.');
		if (!(await allowed(env, env.SHARE_CREATES, userId))) return fail(429, TOO_MANY);
		const refused = refuseWords(body?.title, body?.text) ?? (await refuseSuspended(env, userId));
		if (refused) return refused;
		if (n === undefined) {
			const issue = readIssue(body);
			if (!issue) return fail(400, 'This issue can’t be posted.');
			const opened = await store.openIssue(userId, user.username, id, issue, Date.now());
			if (opened === undefined) return gone();
			await tellWorkers(opened);
			return answer(opened);
		}
		const text = readReply(body);
		if (!text) return fail(400, 'This reply can’t be posted.');
		if (!(await store.reply(userId, user.username, id, n, text, Date.now()))) return gone();
		await tellWorkers(n);
		return answer(n);
	}

	if (action === 'state') {
		const open = body?.open;
		if (typeof open !== 'boolean') return fail(400, 'Bad request.');
		return (await orAdmin(open ? 'issue-opened' : 'issue-closed', (admin) =>
			store.setIssueOpen(userId, id, n, open, admin)
		))
			? answer(n)
			: gone();
	}

	if (action === 'remove') {
		const reply = body?.reply;
		if (reply !== undefined && typeof reply !== 'string') return fail(400, 'Bad request.');
		return (await orAdmin('issue-deleted', (admin) =>
			store.removeFromIssue(userId, id, n, reply, admin)
		))
			? json({ ok: true })
			: gone();
	}

	return fail(405, 'Method not allowed');
}
