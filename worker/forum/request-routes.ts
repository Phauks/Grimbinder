/**
 * App requests (src/lib/core/forum/forum.ts `REQUEST_ASKS`), where the forum meets the reports:
 * the requests only their writer and the admins read, under `/api/forum/requests/<id>`, and what
 * a public one was sent with. A private request needs no age and may come from a suspended
 * account, because nobody but the admins reads it (the privacy page).
 */
import {
	POSTS_A_PAGE,
	readPost,
	readPostText,
	readReplyId,
	readStatus,
	type ForumAction,
	type ForumList,
	type ForumListRequest,
	type ForumPost,
	type ForumPostRequest,
	type ForumThread,
	type ForumWriter,
	type RequestSent
} from '../../src/lib/core/forum/forum.ts';
import {
	APPLY_KIND,
	askOf,
	KIND_OF,
	parseReportDraft
} from '../../src/lib/core/protocol/reports/reports-protocol.ts';
import { userStub, type AccountEnv } from '../account/objects.ts';
import { fail, json } from '../friends/routes.ts';
import { allowed } from '../rate-limits.ts';
import { reportBox, type ReportBoxEnv, type StoredReport } from '../report-box.ts';
import type { PrivateRequest } from '../requests.ts';
import type { ShareEnv } from '../share.ts';
import type { ForumReader } from './forum.ts';

export type RequestsEnv = AccountEnv &
	ReportBoxEnv &
	Pick<ShareEnv, 'SHARE_CREATES' | 'SHARE_LIMITS'>;

const GONE = 'This is no longer here.';

/** Who sent it, as they are called now; no name when it came without an account, or it has none. */
async function writerOf(env: RequestsEnv, account: string | undefined): Promise<ForumWriter> {
	const profile = account === undefined ? undefined : await userStub(env, account).profile();
	return { username: profile?.username ?? '', icon: profile?.icon ?? null };
}

async function toPost(env: RequestsEnv, asked: PrivateRequest): Promise<ForumPost> {
	return {
		n: asked.id,
		board: 'requests',
		title: asked.title,
		writer: await writerOf(env, asked.account),
		at: asked.at,
		lastAt: asked.lastAt,
		replies: asked.replies,
		pinned: false,
		closed: false,
		settled: false,
		request: {
			ask: askOf(asked.kind),
			status: asked.status,
			private: true,
			...(asked.account === undefined && { signedOut: true }),
			...(asked.kind === APPLY_KIND && { application: true })
		}
	};
}

/**
 * A page of App requests, or of someone's own posts: the forum's, when the reader may read it (`listed`, everything up to
 * the end of that page), joined with the private ones the reader sees.
 */
export async function requestList(
	env: RequestsEnv,
	asked: ForumListRequest,
	reader: ForumReader,
	listed: ForumList | undefined
): Promise<ForumList> {
	const kept = await reportBox(env).requests({
		...((asked.mine || !reader.admin) && { account: reader.account }),
		search: asked.search,
		status: asked.status,
		limit: asked.page * POSTS_A_PAGE
	});
	const all = [
		...(listed?.posts ?? []).map((post) => ({ post, lastAt: post.lastAt, first: post.pinned })),
		...kept.requests.map((request) => ({ request, lastAt: request.lastAt, first: false }))
	].sort((a, b) => Number(b.first) - Number(a.first) || b.lastAt - a.lastAt);
	const count = (listed?.count ?? 0) + kept.count;
	const pages = Math.max(1, Math.ceil(count / POSTS_A_PAGE));
	const page = Math.min(asked.page, pages);
	const shown = all.slice((page - 1) * POSTS_A_PAGE, page * POSTS_A_PAGE);
	return {
		posts: await Promise.all(
			shown.map((each) => ('post' in each ? each.post : toPost(env, each.request)))
		),
		page,
		pages,
		count,
		asOf: Date.now(),
		accepted: listed?.accepted ?? false
	};
}

function toSent(report: StoredReport): RequestSent {
	const { id, contact, page, build, device, details, scriptName, hasScript, hasGame } = report;
	return {
		report: id,
		contact,
		page,
		build,
		device,
		details,
		scriptName,
		...(hasScript && { hasScript }),
		...(hasGame && { hasGame })
	};
}

/** What a post was sent with, when it is a request and `reader` may see that. */
export async function sentWithPost(
	env: RequestsEnv,
	n: number,
	reader: ForumReader
): Promise<RequestSent | undefined> {
	const report = await reportBox(env).sentWith({ post: n });
	return report && (reader.admin || report.userId === reader.account) ? toSent(report) : undefined;
}

/** Keeps what a new request was sent with, for its writer and the admins. */
export async function keepSent(
	env: RequestsEnv,
	n: number,
	account: string,
	{ ask, title, text }: ForumPostRequest,
	sent: unknown,
	now: number
): Promise<void> {
	if (!ask) return;
	const draft = parseReportDraft({
		...(typeof sent === 'object' ? sent : {}),
		kind: KIND_OF[ask],
		title,
		body: text
	});
	if ('error' in draft) return console.error('Request: sent without its details', draft.error);
	// Only what the form sends; never what a report of harm is about.
	delete draft.message;
	delete draft.about;
	delete draft.sendId;
	await reportBox(env).add(draft, now, account, undefined, undefined, n);
}

async function requestThread(
	env: RequestsEnv,
	id: number,
	reader: ForumReader
): Promise<ForumThread | undefined> {
	const box = reportBox(env);
	const [found, sent] = await Promise.all([box.request(id), box.sentWith({ id })]);
	if (!found || !sent) return undefined;
	const { request, replies } = found;
	const mine = request.account === reader.account;
	if (!mine && !reader.admin) return undefined;
	const post = await toPost(env, request);
	return {
		post,
		words: { writer: post.writer, text: request.text, at: request.at, links: false, mine },
		replies: replies.map(({ account, username, icon, ...reply }) => ({
			...reply,
			writer: { username, icon },
			links: true,
			mine: account === reader.account,
			settled: false
		})),
		accepted: true,
		sent: toSent(sent)
	};
}

/** Answers for one private request: to read it, or to do something to it. */
export async function onRequest(
	env: RequestsEnv,
	reader: ForumReader,
	me: ForumWriter,
	{ id, action }: { id: number; action?: ForumAction },
	body: Record<string, unknown> | undefined
): Promise<Response> {
	const thread = await requestThread(env, id, reader);
	if (!thread) return fail(404, GONE);
	if (!body) return action ? fail(404, 'Not found') : json(thread);
	const box = reportBox(env);
	const reply = readReplyId(body.reply);
	if (body.reply != null && !reply) return fail(400, 'Bad request.');
	const now = Date.now();
	// What an admin does to someone else's request; its writer does some of the same to their own.
	const theirs = !thread.words.mine;
	const line = { at: now, admin: reader.account, report: id };

	let done: boolean;
	if (action === 'remove') {
		const own = reply ? thread.replies.some((each) => each.id === reply && each.mine) : !theirs;
		done = await box.removeRequest(id, reply, reader.admin ? undefined : reader.account);
		if (done && !own) {
			await box.addLog({ ...line, action: reply ? 'request-reply-deleted' : 'report-deleted' });
		}
	} else if (action === 'status') {
		const status = readStatus(body.status);
		if (!reader.admin) return fail(403, 'Only an admin can do this.');
		if (!status) return fail(400, 'Bad request.');
		done = await box.setStatus(id, status);
		if (done) await box.addLog({ ...line, action: 'report-status', status });
	} else {
		const text = readPostText(body);
		if (!text) return fail(400, 'This can’t be sent.');
		if (!(await allowed(env, env.SHARE_CREATES, reader.account))) {
			return fail(429, 'Too many attempts. Wait a minute, then try again.');
		}
		if (action === 'reply') {
			done = await box.replyToRequest(id, { ...me, account: reader.account }, text, now);
			if (done && theirs) await box.addLog({ ...line, action: 'request-answered' });
		} else if (action === 'edit' && reply) {
			done = await box.editRequest(id, reader.account, { reply, text }, now);
		} else {
			const post = readPost(body);
			if (action !== 'edit' || !post?.ask) return fail(400, 'This can’t be sent.');
			const { title, ask } = post;
			done = await box.editRequest(id, reader.account, { title, text, ask }, now);
		}
	}
	return done ? json((await requestThread(env, id, reader)) ?? null) : fail(404, GONE);
}
