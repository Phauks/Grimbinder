import type { WorkshopAction } from '../src/lib/core/protocol/admin/act-protocol.ts';
import {
	type IssueTarget,
	readIssue,
	readReply
} from '../src/lib/core/workshop/workshop-issues.ts';
import { getUser, isKeyRequest, readBody } from './account/routes.ts';
import { isAdmin } from './admins.ts';
import { fail, json } from './friends/routes.ts';
import { allowed } from './rate-limits.ts';
import { refuseWords } from './stopped-words.ts';
import type { WorkshopApi } from './workshop-api.ts';
import { asAdmin } from './workshop-log.ts';
import { refuseSuspended, TOO_MANY } from './workshop-refusals.ts';
import type { WorkshopRoutesEnv } from './workshop-routes.ts';

/**
 * An item's issues: anyone reads one; opening, answering, closing and deleting stay with a
 * signed-in session, never a key.
 */
export async function handleIssue(
	request: Request,
	env: WorkshopRoutesEnv,
	url: URL,
	store: WorkshopApi,
	{ id, n, action }: IssueTarget
): Promise<Response> {
	const gone = () => fail(404, 'This is no longer in the Workshop.');
	if (request.method === 'GET') {
		if (n === undefined || action) return fail(405, 'Method not allowed');
		const reader = await getUser(request, env);
		const thread = await store.issue(id, n, reader?.userId);
		return thread ? json(thread) : gone();
	}
	if (request.method !== 'POST') return fail(405, 'Method not allowed');
	if (isKeyRequest(request)) return fail(403, 'This key can’t do that.');
	const auth = await getUser(request, env);
	if (!auth) return fail(401, 'Sign in first.');
	const { userId, user } = auth;
	const body = await readBody(request);
	/** Tries as this account, then again as an admin if it is one. */
	const orAdmin = async (action: WorkshopAction, change: (admin: boolean) => Promise<boolean>) =>
		(await change(false)) ||
		((await isAdmin(env, url, auth)) &&
			(await asAdmin(env, store, userId, id, action, () => change(true))));
	const answer = async (number: number) => {
		const thread = await store.issue(id, number, userId);
		return thread ? json(thread) : gone();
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
			return opened === undefined ? gone() : answer(opened);
		}
		const text = readReply(body);
		if (!text) return fail(400, 'This reply can’t be posted.');
		return (await store.reply(userId, user.username, id, n, text, Date.now())) ? answer(n) : gone();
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
