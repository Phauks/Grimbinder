import {
	ADMIN_ACT_API,
	ADMIN_LOG_API,
	parseAct,
	parseSiteAct,
	type ActDone,
	type ActRequest,
	type AdminAction,
	type AdminLog,
	type LogLine,
	type SiteActRequest
} from '../src/lib/features/admin/act-protocol.ts';
import { usernameKey } from '../src/lib/features/account/account-protocol.ts';
import { type NewNotice, type ToldAction } from '../src/lib/features/account/notices.ts';
import { isReportRule } from '../src/lib/features/reports/report-rules.ts';
import { reportedThing } from '../src/lib/features/reports/reports-protocol.ts';
import { deleteAccount, SUBSCRIPTION_KEPT } from './account/delete.ts';
import { deletedEmail, emailSender, suspendedEmail, type Email } from './account/email.ts';
import { nameStub, userStub } from './account/objects.ts';
import { getUser, sameOriginJson, type Env } from './account/routes.ts';
import { isAdmin, isAdminAccount } from './admins.ts';
import { friendBook } from './friends/routes.ts';
import { noStore, text } from './http.ts';
import { endMaintenance, planMaintenance, tellRooms } from './maintenance.ts';
import {
	MAINTENANCE_HEADER,
	MAINTENANCE_OVER,
	toHeader
} from '../src/lib/core/maintenance/maintenance.ts';
import { tellAll, type MessagesRoutesEnv } from './messages/routes.ts';
import { takeDownRecording, type RecordingReportEnv } from './record/report.ts';
import { reportBox } from './report-box.ts';
import type { RoomEnv } from './room.ts';

export type ActEnv = Env & MessagesRoutesEnv & RoomEnv & RecordingReportEnv;

const DAY_MS = 24 * 60 * 60 * 1000;
const GONE = 'That no longer exists.';

/** Something that stopped an action, in words for the admin; nothing was done. */
class Refused extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}

interface Acting {
	env: ActEnv;
	url: URL;
	now: number;
	act: ActRequest;
}
/** The account that was acted on, when there is one. */
type Done = Promise<string | undefined>;

const roomOf = (env: ActEnv, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));

/** An admin stops being one before anyone can do this to their account. */
async function refuseAdmin(env: ActEnv, url: URL, id: string, why: string): Promise<void> {
	const email = (await userStub(env, id).profile())?.email;
	if (email && (await isAdminAccount(env, url, email))) throw new Refused(why, 409);
}

async function suspend({ env, url, now, act }: Acting): Done {
	const id = act.account!;
	const user = userStub(env, id);
	await refuseAdmin(env, url, id, 'Admin accounts can’t be suspended.');
	if (!isReportRule(act.rule)) throw new Refused('Bad request', 400);
	const { rule, reason = '' } = act;
	await user.moderate({ suspend: { until: endOf(act, now), rule, reason, at: now } });
	// Where it is now: out of the call, and its own game off Public games.
	for (const code of await friendBook(env, id).rooms(now, true)) {
		await roomOf(env, code)
			.byAdmin({ suspended: id })
			.catch((error: unknown) => console.error('Suspended: a room not told', String(error)));
	}
	return id;
}

const endOf = ({ days }: ActRequest, now: number): number | null =>
	days ? now + days * DAY_MS : null;

async function onRoom({ env, act }: Acting): Done {
	const done = await roomOf(env, act.room!).byAdmin(act.action as 'end-listing' | 'close-room');
	if (!done) throw new Refused(GONE, 404);
	return done.account;
}

/** Takes down the message a report is about, for everyone. */
async function deleteMessage({ env, act }: Acting): Done {
	const box = reportBox(env);
	const message = await box.message(act.report!);
	if (!message || message.deleted || reportedThing(message) === 'recording' || !env.DATA)
		throw new Refused(GONE, 404);
	const told = await env.DATA.takeDownMessage(message.chat, message.line);
	await box.messageDeleted(act.report!);
	await tellAll(env, told);
	return (await box.answering(act.report!))?.account;
}

/** Takes down the call recording a report is about; its account is the one it was kept for. */
async function deleteRecording({ env, act }: Acting): Done {
	const box = reportBox(env);
	const message = await box.message(act.report!);
	if (!message || message.deleted || reportedThing(message) !== 'recording')
		throw new Refused(GONE, 404);
	const taken = await takeDownRecording(env, message.line).catch((error: unknown) => {
		console.error('recording not taken down', String(error));
		throw new Refused('The recording could not be deleted. Try again.', 503);
	});
	if (!taken) throw new Refused('Recordings are kept only on test builds', 503);
	await box.messageDeleted(act.report!);
	return taken.owner;
}

const PERFORM: Record<AdminAction, (acting: Acting) => Done> = {
	suspend,
	lift: async ({ env, act }) => {
		await userStub(env, act.account!).moderate({ lift: true });
		return act.account;
	},
	'clear-profile': async ({ env, now, act }) => {
		await userStub(env, act.account!).clearLook(now);
		return act.account;
	},
	'remove-username': async ({ env, act }) => {
		const { old } = await userStub(env, act.account!).clearUsername();
		if (old !== null) await nameStub(env, usernameKey(old)).release(act.account!);
		return act.account;
	},
	'delete-account': async ({ env, url, act }) => {
		await refuseAdmin(env, url, act.account!, 'Admin accounts can’t be deleted here.');
		if (!(await deleteAccount(env, url, act.account!))) throw new Refused(SUBSCRIPTION_KEPT, 502);
		return act.account;
	},
	'end-listing': onRoom,
	'close-room': onRoom,
	'delete-message': deleteMessage,
	'delete-recording': deleteRecording,
	nothing: async ({ env, act }) => {
		if (!(await reportBox(env).answering(act.report!))) throw new Refused(GONE, 404);
		return undefined;
	}
};

/** What the person whose account it is hears of it. */
function noticeOf({ act, now }: Acting): NewNotice | undefined {
	const { action, rule, reason, report } = act;
	// They asked for it, so they know.
	if (action === 'delete-account' || action === 'nothing' || rule === 'asked') return undefined;
	return {
		at: now,
		action: action satisfies ToldAction,
		...(rule && { rule, reason }),
		...(report !== undefined && { reported: true }),
		...(action === 'suspend' && { until: endOf(act, now) })
	};
}

/** What is emailed as well: what they may not open the app to find out. */
function emailOf({ act, now }: Acting, to: string): Email | undefined {
	const { action, rule, reason = '' } = act;
	const reported = act.report !== undefined;
	if (action === 'suspend' && isReportRule(rule)) {
		return suspendedEmail(to, { until: endOf(act, now), rule, reason }, reported);
	}
	return action === 'delete-account' ? deletedEmail(to, rule, reason, reported) : undefined;
}

/** Closes the report this answers and tells its sender, the first time only. */
async function answerReport({ env, act, now }: Acting, about: string | undefined): Promise<void> {
	const box = reportBox(env);
	const report = act.report === undefined ? undefined : await box.answering(act.report);
	if (!report?.open) return;
	const acted = act.action !== 'nothing';
	await box.setStatus(act.report!, acted ? 'done' : 'declined');
	if (report.sender && report.sender !== about) {
		await userStub(env, report.sender).moderate({ tell: { at: now, report: act.report!, acted } });
	}
}

/** Does it, writes it down, then tells everyone who should hear. */
async function perform(acting: Acting, admin: string): Promise<ActDone> {
	const { env, url, now, act } = acting;
	const profile = act.account ? await userStub(env, act.account).profile() : undefined;
	if (act.account && !profile) throw new Refused(GONE, 404);
	const account = await PERFORM[act.action](acting);

	const line = { at: now, admin, ...(account && { account }), report: act.report, rule: act.rule };
	const box = reportBox(env);
	await box.addLog({
		...line,
		action: act.action,
		room: act.room,
		reason: act.reason,
		days: act.days
	});
	if (act.deleteMessage) {
		// The suspension's own notice covers it; gone already is as good.
		await deleteMessage(acting).then(
			() => box.addLog({ ...line, action: 'delete-message', reason: act.reason }),
			(error: unknown) => {
				if (!(error instanceof Refused)) throw error;
			}
		);
	}

	const notice = noticeOf(acting);
	if (account && notice) await userStub(env, account).moderate({ tell: notice });
	const email = profile && emailOf(acting, profile.email);
	let emailed = true;
	if (email) {
		// Done all the same when the email doesn't go, and the admin hears that it didn't: after a
		// deletion nothing else tells the person.
		await emailSender(env, url)
			.send(email)
			.catch((error: unknown) => {
				emailed = false;
				console.error('Admin act: not emailed', String(error));
			});
	}
	await answerReport(acting, account);
	return { emailed };
}

/** Closes the site or opens it again. The answer says how it now is, as others will a little later. */
async function onSite(env: ActEnv, asked: SiteActRequest, admin: string): Promise<Response> {
	const { action, maintenance: request } = asked;
	const planned = request && (await planMaintenance(env, request));
	if (request ? !planned : !(await endMaintenance(env))) {
		return text('Only the live site can be closed for maintenance.', 503);
	}
	// Done, whether or not the rooms or the log can be reached: they may be what is broken.
	const after = await Promise.allSettled([
		tellRooms(env, planned),
		reportBox(env).addLog({
			at: Date.now(),
			admin,
			action,
			...(planned?.message && { reason: planned.message })
		})
	]);
	for (const each of after) {
		if (each.status === 'rejected') console.error('maintenance:', String(each.reason));
	}
	return Response.json({ emailed: true } satisfies ActDone, {
		headers: { ...noStore, [MAINTENANCE_HEADER]: planned ? toHeader(planned) : MAINTENANCE_OVER }
	});
}

/** The log with today's usernames, each account looked up once. */
async function log(env: ActEnv): Promise<AdminLog> {
	const lines = await reportBox(env).log();
	const ids = new Set(
		lines.flatMap(({ admin, account }) => (account ? [admin, account] : [admin]))
	);
	const names = new Map(
		await Promise.all(
			[...ids].map(async (id): Promise<[string, string | null]> => {
				const profile = await userStub(env, id).profile();
				return [id, profile ? (profile.username ?? '') : null];
			})
		)
	);
	return {
		lines: lines.map((line): LogLine => ({
			...line,
			adminName: names.get(line.admin) ?? null,
			...(line.account && { accountName: names.get(line.account) ?? null })
		}))
	};
}

/** `/api/admin/act` and `/api/admin/log` (act-protocol.ts); undefined for other paths. */
export async function handleAdminAct(
	request: Request,
	env: ActEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== ADMIN_ACT_API && url.pathname !== ADMIN_LOG_API) return undefined;
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);
	if (url.pathname === ADMIN_LOG_API) return Response.json(await log(env), { headers: noStore });

	const raw: unknown = await request.json().catch(() => undefined);
	const site = parseSiteAct(raw);
	if (site) return onSite(env, site, auth.userId);
	const act = parseAct(raw);
	if (!act) return text('Bad request', 400);
	try {
		const done = await perform({ env, url, now: Date.now(), act }, auth.userId);
		return Response.json(done, { headers: noStore });
	} catch (error) {
		if (error instanceof Refused) return text(error.message, error.status);
		throw error;
	}
}
