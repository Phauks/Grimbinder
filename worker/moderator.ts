/**
 * What moderators see and do (core/protocol/admin/moderator-protocol.ts). They read only the
 * reports of what people wrote or showed, and act on nothing else: who and what an act is on is
 * worked out here from the report, never taken from the app.
 */
import type { ActRequest, StoredLogLine } from '../src/lib/core/protocol/admin/act-protocol.ts';
import {
	MODERATOR_ACT_API,
	MODERATOR_AGREE_API,
	MODERATOR_RULES_AT,
	parseModeratorAct,
	type ModeratorAct
} from '../src/lib/core/protocol/admin/moderator-protocol.ts';
import { RECORDING_CHAT, STREAM_CHAT } from '../src/lib/core/protocol/reports/reports-protocol.ts';
import { readCappedJson } from '../src/lib/core/sync/request-body.ts';
import { reportEmail, suspendingStoppedEmail } from './account/email.ts';
import { directoryStub } from './account/objects.ts';
import { getUser } from './account/routes.ts';
import { answers, perform, Refused, type ActEnv } from './admin-act.ts';
import type { AdminSession } from './admin-code.ts';
import { emailAdmins } from './admin-emails.ts';
import { roleRights } from './admins.ts';
import { noStore, text } from './http.ts';
import { reportBox, type StoredReport } from './report-box.ts';
import { moderatorReads } from './moderator-view.ts';
import { fromApp } from './reports.ts';

const MAX_BODY = 4000;
const GONE = 'Someone else has this report now.';
const NOTHING_THERE = 'This report isn’t about that.';

/** The report, when this moderator may still act on it. */
async function open(env: ActEnv, reader: string, id: number) {
	const all = await reportBox(env).list(false, true, true, true);
	const { readable, team } = await moderatorReads(env, all, reader);
	const report = all.find((each) => each.id === id);
	if (!report || !readable.has(id)) throw new Refused(GONE, 404);
	return { report, readable, team };
}

/** The act as the admins' code takes it, on what the report is about and nothing else. */
async function requestFor(
	env: ActEnv,
	asked: ModeratorAct,
	{ about }: StoredReport
): Promise<ActRequest> {
	const { action, report, rule, reason, days, name, deleteMessage } = asked;
	if (action === 'send-to-admin') throw new Refused('Bad request', 400);
	const on = (kind: string): string => {
		if (about?.kind !== kind) throw new Refused(NOTHING_THERE, 409);
		return about.id;
	};
	const act: ActRequest = { action, report, rule, reason };
	switch (action) {
		case 'suspend':
		case 'clear-profile':
			if (!about?.account) throw new Refused(NOTHING_THERE, 409);
			return { ...act, account: about.account, days, deleteMessage };
		case 'end-listing':
			return { ...act, room: on('game') };
		case 'rename-group':
			return { ...act, group: on('group'), name };
		case 'hide-item':
			return { ...act, item: on('item') };
		case 'delete-message': {
			const message = await reportBox(env).message(report);
			if (!message || [RECORDING_CHAT, STREAM_CHAT].includes(message.chat))
				throw new Refused(NOTHING_THERE, 409);
			return act;
		}
		case 'nothing':
			return act;
	}
}

async function act(env: ActEnv, url: URL, auth: AdminSession, asked: ModeratorAct) {
	const now = Date.now();
	const box = reportBox(env);
	const { report, readable, team } = await open(env, auth.userId, asked.report);
	const line: Pick<StoredLogLine, 'at' | 'admin' | 'moderator'> = {
		at: now,
		admin: auth.userId,
		moderator: true
	};
	if (asked.action === 'send-to-admin') {
		await box.sendToAdmins(report.id);
		await box.addLog({ ...line, action: 'sent-to-admin', report: report.id });
		await emailAdmins(env, url, (to) => reportEmail(to, report.id));
		return { emailed: true };
	}
	const request = await requestFor(env, asked, report);
	const { post, reports } = await answers(env, request);
	const leftOpen = reports.filter((id) => !readable.has(id));
	// Closing it would put back what an admin may still take down.
	if (leftOpen.length && request.action === 'nothing') {
		throw new Refused('An admin is looking at this one.', 409);
	}
	if (request.account && team.has(request.account)) throw new Refused(GONE, 404);
	if (request.action === 'suspend') {
		const turn = await box.takeSuspension(auth.userId, now);
		if (!turn.ok) {
			if (turn.tell) {
				await box.addLog({ ...line, action: 'suspend-stopped' });
				await emailAdmins(env, url, (to) => suspendingStoppedEmail(to, auth.user.username));
			}
			throw new Refused('You’ve suspended as many as you can for now. Try again later.', 429);
		}
	}
	return perform(
		{
			env,
			url,
			now,
			admin: auth.userId,
			moderator: true,
			act: request,
			post,
			reports: reports.filter((id) => readable.has(id)),
			leftOpen
		},
		auth
	);
}

/** Keeps an admin's or a moderator's yes to the rules until the role ends. */
async function agree(env: ActEnv, { userId, user }: AdminSession): Promise<Response> {
	if (!user.adult) return text('You need to be 18 or over.', 409);
	const now = Date.now();
	if (!(await directoryStub(env)?.agreed(userId, { rules: MODERATOR_RULES_AT, at: now }))) {
		return text('Not found', 404);
	}
	return new Response(null, { status: 204, headers: noStore });
}

/** Answers 404 unless a moderator's session asks, like the admin routes; undefined for other paths. */
export async function handleModerator(
	request: Request,
	env: ActEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== MODERATOR_ACT_API && url.pathname !== MODERATOR_AGREE_API) return undefined;
	const auth = await getUser(request, env);
	const rights = auth && (await roleRights(env, url, auth));
	const agreeing = url.pathname === MODERATOR_AGREE_API;
	const agrees = agreeing && (rights?.agrees || rights?.moderator === 'agree');
	if (!auth || (rights?.moderator !== 'ready' && !agrees)) {
		return text('Not found', 404);
	}
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!fromApp(request, url)) return text('This request must come from the app', 403);
	if (agreeing) return agree(env, auth);
	const asked = parseModeratorAct(await readCappedJson(request, MAX_BODY));
	if (!asked) return text('Bad request', 400);
	try {
		return Response.json(await act(env, url, auth, asked), { headers: noStore });
	} catch (error) {
		if (error instanceof Refused) return text(error.message, error.status);
		throw error;
	}
}
