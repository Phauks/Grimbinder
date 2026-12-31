/**
 * `/api/forum/*` (src/lib/core/forum/forum.ts): signed-in people of 18 or over read; writing also
 * takes a username and having accepted the forum's rules, but for a request kept private
 * (request-routes.ts). An account key does nothing
 * here. Until `FORUM_OPEN`, it answers only admins.
 */
import { AGES } from '../../src/lib/core/ages.ts';
import {
	FORUM_API,
	FORUM_LIST_API,
	FORUM_OPEN,
	FORUM_POSTS_API,
	FORUM_RULES_API,
	NEW_ACCOUNT_MS,
	parsePostPath,
	parseRequestPath,
	readListRequest,
	readPost,
	readPostText,
	readReplyId,
	readStatus,
	type ForumAction
} from '../../src/lib/core/forum/forum.ts';
import { MAX_REPORT_BYTES } from '../../src/lib/core/protocol/reports/reports-protocol.ts';
import { isSuspended } from '../account/objects.ts';
import { getUser, isKeyRequest, readBody, sameOriginJson } from '../account/routes.ts';
import { isAdmin, type AdminsEnv } from '../admins.ts';
import { blockAccount, fail, friendBook, json, type FriendsEnv } from '../friends/routes.ts';
import { allowed } from '../rate-limits.ts';
import { reportBox } from '../report-box.ts';
import type { ShareEnv } from '../share.ts';
import { forum, type ForumApi } from './api.ts';
import type { ForumReader, ForumRefusal, Writing } from './forum.ts';
import {
	keepSent,
	onRequest,
	requestList,
	sentWithPost,
	type RequestsEnv
} from './request-routes.ts';
import { refuseWords } from '../stopped-words.ts';
import type { StoredLogLine } from '../../src/lib/core/protocol/admin/act-protocol.ts';

export type ForumRoutesEnv = FriendsEnv &
	AdminsEnv &
	RequestsEnv &
	Pick<ShareEnv, 'SHARE_CREATES' | 'SHARE_LIMITS'>;

const GONE = 'This is no longer in the forum.';

const REFUSALS: Record<ForumRefusal, [status: number, error: string]> = {
	gone: [404, GONE],
	hidden: [409, 'This post is hidden until an admin has looked at it.'],
	closed: [409, 'This post is closed to new replies.'],
	full: [409, 'This post can’t have any more replies.'],
	limit: [429, 'You’ve reached today’s limit for writing in the forum. Try again tomorrow.'],
	rules: [409, 'Read and accept the forum’s rules first.']
};
const refuse = (why: ForumRefusal) => fail(...REFUSALS[why]);

type SignedIn = NonNullable<Awaited<ReturnType<typeof getUser>>>;

/** Whether someone may read the forum, and so report what is in it. */
export async function mayReadForum(env: AdminsEnv, url: URL, auth: SignedIn): Promise<boolean> {
	return !!auth.user.adult && (FORUM_OPEN || (await isAdmin(env, url, auth)));
}

/**
 * Who is writing, or the answer that says why they can't. Every post, reply and edit asks this,
 * so a new reason not to write goes here.
 */
async function writing(env: ForumRoutesEnv, auth: SignedIn): Promise<Writing | Response> {
	const { user, userId } = auth;
	if (!user.username) return fail(409, 'Choose a username first.');
	if (await isSuspended(env, userId)) {
		return fail(403, 'Your account is suspended, so you can’t post in the forum.');
	}
	if (!(await allowed(env, env.SHARE_CREATES, userId))) {
		return fail(429, 'Too many attempts. Wait a minute, then try again.');
	}
	return {
		account: userId,
		username: user.username,
		icon: user.icon,
		links: Date.now() - user.createdAt >= NEW_ACCOUNT_MS
	};
}

/** Handles `/api/forum` and below; undefined for any other path. */
export async function handleForum(
	request: Request,
	env: ForumRoutesEnv,
	url: URL
): Promise<Response | undefined> {
	const path = url.pathname;
	if (!path.startsWith(`${FORUM_API}/`)) return undefined;
	const post = request.method === 'POST';
	if (!post && request.method !== 'GET') return fail(405, 'Method not allowed');
	if (post && !sameOriginJson(request, url)) {
		return fail(403, 'This request must come from the app.');
	}
	const auth = isKeyRequest(request) ? undefined : await getUser(request, env);
	if (!auth) return fail(401, 'Sign in first.');
	const admin = await isAdmin(env, url, auth);
	const own = parseRequestPath(path);
	if (own) {
		const { username, icon } = auth.user;
		return onRequest(
			env,
			{ account: auth.userId, blocked: [], admin },
			{ username: username ?? '', icon },
			own,
			post ? ((await readBody(request, 20_000)) ?? {}) : undefined
		);
	}
	const reads = !!auth.user.adult && (FORUM_OPEN || admin);
	if (path === FORUM_LIST_API && post && !reads) {
		// Their own private requests, which need no age, are the one thing they can list.
		const asked = readListRequest((await readBody(request, 20_000)) ?? {});
		if (asked.board === 'requests') {
			const reader = { account: auth.userId, blocked: [], admin: false };
			return json(await requestList(env, asked, reader, undefined));
		}
	}
	if (!FORUM_OPEN && !admin) return fail(404, 'The forum isn’t open yet.');
	if (!auth.user.adult) return fail(403, `The forum is for people ${AGES.forum} or over.`);
	const store = forum(env);
	if (!store) return fail(503, 'The forum isn’t available on this site.');

	const reader: ForumReader = {
		account: auth.userId,
		blocked: await friendBook(env, auth.userId).apart(),
		admin
	};
	const thread = async (n: number) => {
		const found = await store.thread(n, reader);
		if (!found) return fail(404, GONE);
		const sent = found.post.request && (await sentWithPost(env, n, reader));
		return json(sent ? { ...found, sent } : found);
	};

	const target = parsePostPath(path);
	if (!post) return target && !target.action ? thread(target.n) : fail(404, 'Not found');
	// A new request can carry a script and a game.
	const largest = path === FORUM_POSTS_API ? MAX_REPORT_BYTES : 20_000;
	const body = (await readBody(request, largest)) ?? {};

	if (path === FORUM_LIST_API) {
		const asked = readListRequest(body);
		// Requests kept private are among someone's own posts, but are about no game.
		const joined = asked.board === 'requests' || (asked.mine && !asked.board && !asked.game);
		return json(
			joined
				? await requestList(env, asked, reader, await store.list(asked, reader, true))
				: await store.list(asked, reader)
		);
	}
	if (path === FORUM_RULES_API) {
		const taken = typeof body.at === 'number' && (await store.accept(auth.userId, body.at));
		return taken
			? json({ accepted: true })
			: fail(409, 'The rules have changed. Read them again first.');
	}
	if (path === FORUM_POSTS_API) {
		const asked = readPost(body);
		if (!asked) return fail(400, 'This post can’t be posted.');
		if (asked.board === 'news' && !admin) return fail(403, NEWS);
		const refused = refuseWords(asked);
		if (refused) return refused;
		const by = await writing(env, auth);
		if (by instanceof Response) return by;
		const now = Date.now();
		const started = await store.start(by, asked, now);
		if (typeof started !== 'number') return refuse(started);
		if (asked.board === 'news') {
			await reportBox(env).addLog({
				at: now,
				admin: by.account,
				action: 'post-news',
				post: started
			});
		}
		// Posted all the same when this can't be kept.
		await keepSent(env, started, by.account, asked, body.sent, now).catch((error: unknown) =>
			console.error('Request: sent without its details', String(error))
		);
		return thread(started);
	}
	if (!target?.action) return fail(404, 'Not found');
	const refused = refuseWords(body.text, body.title);
	if (refused) return refused;
	const failed = await act(env, store, auth, reader, target.n, target.action, body);
	// Who blocks the writer of a post no longer sees it, and a deleted post may be gone.
	return failed ?? ((await store.thread(target.n, reader)) ? thread(target.n) : json(null));
}

const NEWS = 'Only the team starts posts in News.';

/** Does one thing to a post or one of its replies; the answer when it can't. */
async function act(
	env: ForumRoutesEnv,
	store: ForumApi,
	auth: SignedIn,
	reader: ForumReader,
	n: number,
	action: ForumAction,
	body: Record<string, unknown>
): Promise<Response | undefined> {
	const me = auth.userId;
	const reply = readReplyId(body.reply);
	// A reply that can't be read must not turn into the post it is in.
	if (body.reply != null && !reply) return fail(400, 'Bad request.');
	const done = (ok: boolean) => (ok ? undefined : fail(404, GONE));
	/** The answer to what only an admin does, written in the admin log when it was done. */
	const logged = async (ok: boolean, line: Pick<StoredLogLine, 'action' | 'status'>) => {
		if (ok) await reportBox(env).addLog({ at: Date.now(), admin: me, post: n, ...line });
		return done(ok);
	};

	switch (action) {
		case 'reply': {
			const text = readPostText(body);
			const under = readReplyId(body.under);
			if (!text || (body.under != null && !under)) return fail(400, 'This reply can’t be posted.');
			const by = await writing(env, auth);
			if (by instanceof Response) return by;
			const refused = await store.reply(by, n, text, under, reader.blocked, Date.now());
			return refused && refuse(refused);
		}
		case 'edit': {
			const text = readPostText(body);
			const post = reply ? undefined : readPost(body);
			if (!text || (!reply && !post)) return fail(400, 'This can’t be posted.');
			if (post?.board === 'news' && !reader.admin) return fail(403, NEWS);
			const by = await writing(env, auth);
			if (by instanceof Response) return by;
			if (!post) return done(await store.editReply(by, n, reply!, text, Date.now()));
			const edited = await store.editPost(by, n, post, Date.now());
			return post.board === 'news' ? logged(edited, { action: 'post-news' }) : done(edited);
		}
		case 'remove': {
			const removed = await store.remove(n, reply, me);
			if (removed && !reply) await reportBox(env).removePost(n);
			return done(removed);
		}
		case 'status': {
			const status = readStatus(body.status);
			if (!status) return fail(400, 'Bad request.');
			if (!reader.admin) return fail(403, 'Only an admin can do this.');
			const marked = await store.mark(n, status);
			const sent = marked && (await reportBox(env).sentWith({ post: n }));
			if (sent) await reportBox(env).setStatus(sent.id, status);
			return logged(marked, { action: 'report-status', status });
		}
		case 'settle':
			return done(await store.settle(me, n, reply));
		case 'block': {
			const other = await store.accountOf(n, reply);
			if (!other || other === me) return fail(404, GONE);
			await blockAccount(env, me, other);
			// The answer is already without them.
			reader.blocked.push(other);
			return undefined;
		}
		case 'pin':
		case 'close': {
			if (typeof body.on !== 'boolean') return fail(400, 'Bad request.');
			if (!reader.admin) return fail(403, 'Only an admin can do this.');
			return logged(await store[action](n, body.on), {
				action: (
					{
						pin: ['post-unpinned', 'post-pinned'],
						close: ['post-opened', 'post-closed']
					} as const
				)[action][body.on ? 1 : 0]
			});
		}
	}
}
