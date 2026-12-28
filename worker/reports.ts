import { noStore, text } from './http.ts';
import {
	MAX_REPORT_BYTES,
	isReportStatus,
	parseReportDraft,
	parseReportDraftPath,
	parseReportGamePath,
	parseReportIdPath,
	parseReportScriptPath,
	APPLY_KIND,
	PRIVATE_REPORT_KINDS,
	REPORT_OPTIONAL_FIELDS,
	REPORTS_API,
	reportedThing,
	type CreatedReport,
	type Report,
	type ReportList,
	type ReportSubject
} from '../src/lib/core/protocol/reports/reports-protocol.ts';
import { readCappedJson } from '../src/lib/core/sync/request-body.ts';
import { userStub } from './account/objects.ts';
import { reportEmail } from './account/email.ts';
import { getUser } from './account/routes.ts';
import { reportedPost } from '../src/lib/core/forum/forum.ts';
import { emailAdmins } from './admin-emails.ts';
import { adminSignInTrusted, roleRights, type AdminsEnv } from './admins.ts';
import { forModerator, moderatorReads } from './moderator-view.ts';
import { forum } from './forum/api.ts';
import { friendGroup } from './friends/groups.ts';
import { mayReadForum } from './forum/routes.ts';
import type { MessagesRoutesEnv } from './messages/lines.ts';
import { reportedStream } from './stream-report.ts';
import { reportedRecording, type RecordingReportEnv } from './record/report.ts';
import { reportAbout, reportedDraft, type AboutEnv } from './report-about.ts';
import {
	reportBox,
	type ReportBox,
	type ReportedMessage,
	type StoredAbout,
	type StoredReport
} from './report-box.ts';

export { ReportBox } from './report-box.ts';

export interface ReportsEnv extends MessagesRoutesEnv, AdminsEnv, AboutEnv, RecordingReportEnv {
	/** Per-address limit on sending, against floods (wrangler.jsonc). */
	REPORT_CREATES: RateLimit;
	/** "off" only in the local e2e server, like SHARE_LIMITS. */
	SHARE_LIMITS?: string;
}

/** What a report is about as the admins see it: its account as it is now, and earlier reports of it. */
async function subject(
	env: ReportsEnv,
	{ account, ...about }: StoredAbout,
	report: StoredReport,
	all: readonly StoredReport[]
): Promise<ReportSubject> {
	const [standing, group] = await Promise.all([
		account ? userStub(env, account).standing() : undefined,
		about.kind === 'group' ? friendGroup(env, about.id).standing() : undefined
	]);
	const seen: ReportSubject = { ...about, ...(group?.closing && { closed: group.closing.until }) };
	if (!account || !standing || standing.state === 'gone') return seen;
	const { user } = standing;
	return {
		...seen,
		account: {
			id: account,
			...(user.username ? { username: user.username } : {}),
			createdAt: user.createdAt,
			...(standing.state === 'closed' && { closed: true as const }),
			earlier: all.filter(
				(r) => r.about?.account === account && r.id < report.id && r.kind !== 'picture'
			).length
		}
	};
}

/** The same for a moderator: of an account, its username and whether it is closed. */
function nameOnly({ account, ...about }: ReportSubject): ReportSubject {
	return {
		...about,
		id: about.kind === 'account' ? '' : about.id,
		...(account && {
			account: {
				...(account.username && { username: account.username }),
				...(account.closed && { closed: true as const })
			}
		})
	};
}

/** Emails the admins about a new report only they read; the report is kept whether or not it goes. */
export async function tellAdmins(
	env: ReportsEnv,
	url: URL,
	box: DurableObjectStub<ReportBox>,
	id: number,
	now: number
): Promise<void> {
	try {
		if (!(await box.worthTelling(id, now))) return;
		await emailAdmins(env, url, (to) => reportEmail(to, id));
	} catch (error) {
		console.error('Report: the admins were not emailed', String(error));
	}
}

/**
 * The reports of harm, security problems and Workshop items (`PRIVATE_REPORT_KINDS`) `reader` may
 * see: admins all of them, any other signed-in account its own. Requests for the app are in the
 * forum (forum/request-routes.ts). Account ids stay here: the reader gets the sender's username
 * and whether it was them.
 */
async function reportList(
	env: ReportsEnv,
	box: DurableObjectStub<ReportBox>,
	reader: { userId: string; admin: boolean; moderator?: boolean; ownTrusted: boolean }
): Promise<ReportList> {
	const names = new Map<string, string | undefined>();
	const reports: Report[] = [];
	const triages = reader.admin || reader.moderator === true;
	const all = await box.list(!triages, true, true, triages);
	const moderated = reader.moderator && (await moderatorReads(env, all, reader.userId)).readable;
	for (const each of all) {
		const own = each.userId !== undefined && each.userId === reader.userId;
		// Without its sender from here on, so nothing below can name them.
		const theirs = !!moderated && moderated.has(each.id);
		const stored = theirs ? forModerator(each) : each;
		const { userId, about, message, forAdmins, ...rest } = stored;
		// It names the chat it was in.
		delete rest.words;
		const report: Report = rest;
		if (message && (reader.admin || theirs)) report.message = message;
		if (forAdmins && reader.admin) report.forAdmins = true;
		if (theirs) {
			if (about) report.about = nameOnly(await subject(env, about, stored, all));
			reports.push(report);
			continue;
		}
		if ((!reader.admin && !own) || !PRIVATE_REPORT_KINDS.includes(report.kind)) continue;
		if (userId !== undefined) {
			if (!names.has(userId)) {
				names.set(userId, (await userStub(env, userId).profile())?.username ?? undefined);
			}
			report.fromAccount = true;
			const name = names.get(userId);
			if (name) report.reporter = name;
			if (own) report.mine = true;
		}
		// Their own reports' details only where sign-in can be trusted (not on other previews).
		if (!reader.admin && !(report.mine && reader.ownTrusted)) {
			for (const key of REPORT_OPTIONAL_FIELDS) delete report[key];
			delete report.hasScript;
			delete report.hasGame;
		}
		if (about && reader.admin) report.about = await subject(env, about, stored, all);
		reports.push(report);
	}
	return { reports, admin: reader.admin, ...(reader.moderator && { moderator: true }) };
}

/** Cookie-signed changes must come from our own pages with a JSON body (as account/routes.ts). */
export function fromApp(request: Request, url: URL): boolean {
	return (
		request.headers.get('Origin') === url.origin &&
		(request.headers.get('Content-Type') ?? '').startsWith('application/json')
	);
}

/** Handles `/api/reports` and `/api/reports/<id>`; undefined for other paths. */
export async function handleReports(
	request: Request,
	env: ReportsEnv,
	url: URL,
	later: (work: Promise<unknown>) => void
): Promise<Response | undefined> {
	if (url.pathname !== REPORTS_API && !url.pathname.startsWith(`${REPORTS_API}/`)) return undefined;
	const box = reportBox(env);

	if (url.pathname === REPORTS_API && request.method === 'POST') {
		// Rate limits key on the caller's address; it is not stored with the report.
		const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
		if (env.SHARE_LIMITS !== 'off' && !(await env.REPORT_CREATES.limit({ key: caller })).success) {
			return text('Slow down', 429);
		}
		const raw = await readCappedJson(request, MAX_REPORT_BYTES);
		if (raw === undefined) return text('Not JSON, or too large', 400);
		const draft = parseReportDraft(raw);
		if ('error' in draft) return text(draft.error, 400);
		// Those come with their picture (pictures/routes.ts).
		if (draft.kind === 'picture') return text('Unknown kind', 400);
		// Someone's words, or someone or something of theirs: for Reports, whatever kind was sent.
		if ((draft.message || draft.about) && !PRIVATE_REPORT_KINDS.includes(draft.kind)) {
			draft.kind = 'removal';
		}
		// Sent while signed in: stored with the account, so it shows under its user.
		const sender = await getUser(request, env);
		// Nobody can be answered, or added to the team, without an account.
		if (draft.kind === APPLY_KIND && !sender) return text('Sign in to apply', 401);
		// About a message they can read: with its words as they are now, so an admin who deletes it
		// sees what goes. Not reached, the app sends the report again later.
		let message: ReportedMessage | undefined;
		if (draft.message && reportedThing(draft.message) === 'recording') {
			// A call recording, by its id: what the admins see is when it started.
			const { chat, line } = draft.message;
			const started = await reportedRecording(env.RECORDINGS, line);
			if (started) message = { chat, line, text: started };
		} else if (draft.message && reportedThing(draft.message) === 'stream') {
			// A live stream, by its room: what the admins see is that and when it started.
			const stream = await reportedStream(env, draft.message.line);
			if (stream) message = { chat: draft.message.chat, ...stream };
		} else if (
			draft.message &&
			sender &&
			env.DATA &&
			(reportedThing(draft.message) !== 'post' || (await mayReadForum(env, url, sender)))
		) {
			const { chat, line } = draft.message;
			const words = await env.DATA.messageSeenBy(sender.userId, chat, line).catch(() => null);
			if (words === null) return text('Not available yet', 503);
			if (words !== undefined) message = { chat, line, text: words };
		}
		const itemDraft = await reportedDraft(env, draft.about, sender?.userId);
		const about =
			itemDraft?.about ?? (await reportAbout(env, draft.about, message, sender?.userId));
		const now = Date.now();
		const id = await box.add(
			draft,
			now,
			sender?.userId,
			message,
			about,
			undefined,
			itemDraft?.copy
		);
		if (id === undefined) return text('Full', 503);
		if (PRIVATE_REPORT_KINDS.includes(draft.kind)) {
			later(tellAdmins(env, url, box, id, now));
			// Only once the admins have the report: what enough of them hide always waits for one.
			const post = message && reportedPost(message.chat, message.line);
			const writer = post && sender && (await forum(env)?.flag(post, sender.userId));
			if (writer) {
				await box.addLog({ at: now, action: 'post-hidden', post: post.n, account: writer });
				await userStub(env, writer).moderate({ tell: { at: now, hidden: post.n } });
			}
		}
		return Response.json({ id } satisfies CreatedReport, { status: 201, headers: noStore });
	}

	// Reading: any signed-in account (reportList decides what it sees). Triage: an admin
	// account only. Answers 404 otherwise, so the routes don't advertise themselves.
	const auth = await getUser(request, env);
	if (!auth) return text('Not found', 404);
	const { admin, moderator } = await roleRights(env, url, auth);
	const scriptId = parseReportScriptPath(url.pathname);
	if (scriptId !== undefined && request.method === 'GET') {
		// Like the rest of what it was sent with: for the admins and its sender. A data Worker
		// from before scripts has no `script` method; then there is none to show.
		const found = await box.script(scriptId).catch(() => undefined);
		const allowed =
			found && (admin || (found.userId === auth.userId && adminSignInTrusted(env, url)));
		return allowed
			? new Response(found.script, {
					headers: { ...noStore, 'Content-Type': 'application/json' }
				})
			: text('Not found', 404);
	}
	const gameId = parseReportGamePath(url.pathname);
	if (gameId !== undefined && request.method === 'GET') {
		// The game it was sent from, like its script: for the admins and its sender. A data
		// Worker from before games has no `game` method; then there is none to show.
		const found = await box.game(gameId).catch(() => undefined);
		const allowed =
			found && (admin || (found.userId === auth.userId && adminSignInTrusted(env, url)));
		return allowed
			? new Response(found.game, {
					headers: { ...noStore, 'Content-Type': 'application/json' }
				})
			: text('Not found', 404);
	}
	if (!admin && url.pathname === REPORTS_API && request.method === 'GET') {
		const ownTrusted = adminSignInTrusted(env, url);
		const reader = {
			userId: auth.userId,
			admin: false,
			moderator: moderator === 'ready',
			ownTrusted
		};
		return Response.json(await reportList(env, box, reader), { headers: noStore });
	}
	if (!admin) return text('Not found', 404);
	const draftId = parseReportDraftPath(url.pathname);
	if (draftId !== undefined && request.method === 'GET') {
		const found = await box.itemDraft(draftId);
		return found
			? new Response(found, { headers: { ...noStore, 'Content-Type': 'application/json' } })
			: text('Not found', 404);
	}
	if (request.method !== 'GET' && !fromApp(request, url)) {
		return text('This request must come from the app', 403);
	}

	if (url.pathname === REPORTS_API && request.method === 'GET') {
		return Response.json(
			await reportList(env, box, { userId: auth.userId, admin: true, ownTrusted: true }),
			{ headers: noStore }
		);
	}
	const id = parseReportIdPath(url.pathname);
	if (id === undefined) return text('Not found', 404);
	// The report alone, never the account it is about: that would show in its Download my data.
	const line = { at: Date.now(), admin: auth.userId, report: id };
	if (request.method === 'PATCH') {
		const body = (await readCappedJson(request, 1000)) as { status?: unknown } | undefined;
		if (!isReportStatus(body?.status)) return text('Bad status', 400);
		// Closed by the decision about its picture alone (worker/pictures/routes.ts).
		if (await box.askedPicture(id)) return text('Decide about the picture first', 409);
		if (!(await box.setStatus(id, body.status))) return text('Not found', 404);
		await box.addLog({ ...line, action: 'report-status', status: body.status });
		return new Response(null, { status: 204, headers: noStore });
	}
	if (request.method === 'DELETE') {
		// Without its report an undecided picture is forgotten, and one the check found nothing
		// wrong with would be online again.
		if (await box.askedPicture(id)) return text('Decide about the picture first', 409);
		if (!(await box.remove(id))) return text('Not found', 404);
		await box.addLog({ ...line, action: 'report-deleted' });
		return new Response(null, { status: 204, headers: noStore });
	}
	return text('Method not allowed', 405);
}
