import {
	ADMIN_ACT_API,
	ADMIN_LOG_API,
	isDeletion,
	parseAct,
	parseSiteAct,
	type ActDone,
	type ActRequest,
	type AdminAction,
	type AdminLog,
	type LogLine,
	type SiteActRequest
} from '../src/lib/core/protocol/admin/act-protocol.ts';
import {
	FORUM_CHAT,
	forumLine,
	reportedPost,
	type ForumPlace
} from '../src/lib/core/forum/forum.ts';
import { givenUntil, type GivenDays } from '../src/lib/core/payments/given-plan.ts';
import { usernameKey } from '../src/lib/core/protocol/account/account-protocol.ts';
import { type NewNotice, type ToldAction } from '../src/lib/core/protocol/account/notices.ts';
import { isReportRule } from '../src/lib/core/protocol/reports/report-rules.ts';
import {
	isClosedStatus,
	reportedThing
} from '../src/lib/core/protocol/reports/reports-protocol.ts';
import { erasedAt } from '../src/lib/core/protocol/account/closing.ts';
import { closeAccount, reopenAccount } from './account/closed.ts';
import { readyToGo } from './account/delete.ts';
import {
	adminDeletedEmail,
	adminStoppedEmail,
	deletedEmail,
	emailSender,
	keptEmail,
	suspendedEmail,
	type Email
} from './account/email.ts';
import { directoryStub, nameStub, userStub } from './account/objects.ts';
import { getUser, sameOriginJson, type Env } from './account/routes.ts';
import { askForCode, type AdminSession } from './admin-code.ts';
import { emailAdmins } from './admin-emails.ts';
import { isAdmin, isAdminAccount } from './admins.ts';
import { giveLicenses, takeLicenses } from './friends/licenses.ts';
import { forum } from './forum/api.ts';
import { tellDiscord } from './discord/group-posts.ts';
import { withDrafts } from './drafts/routes.ts';
import { closeGroup, friendGroup, reopenGroup } from './friends/groups.ts';
import { friendBook } from './friends/routes.ts';
import { noStore, text } from './http.ts';
import { endMaintenance, planMaintenance, tellRooms } from './maintenance.ts';
import {
	MAINTENANCE_HEADER,
	MAINTENANCE_OVER,
	toHeader
} from '../src/lib/core/maintenance/maintenance.ts';
import { tellAll, type MessagesRoutesEnv } from './messages/lines.ts';
import { lookAgainFor } from './voice-channel/look.ts';
import { endReportedStream } from './stream-report.ts';
import { ownerOfRecording, takeDownRecording, type RecordingReportEnv } from './record/report.ts';
import { reportBox } from './report-box.ts';
import { workshop } from './workshop-api.ts';
import { asAdmin } from './workshop-log.ts';
import type { RoomEnv } from './room-env.ts';

export type ActEnv = Env & MessagesRoutesEnv & RoomEnv & RecordingReportEnv;

const DAY_MS = 24 * 60 * 60 * 1000;
const GONE = 'That no longer exists.';
const NOT_CLOSED = 'It’s already open again.';

/** Something that stopped an action, in words for the admin; nothing was done. */
export class Refused extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}

export interface Acting {
	env: ActEnv;
	url: URL;
	now: number;
	/** The account of the admin, or with `moderator` of the moderator. */
	admin: string;
	moderator?: true;
	act: ActRequest;
	/** The forum's post or reply it is about, named itself or by the report it answers. */
	post?: ForumPlace;
	/** The reports it answers: its own, and those about the same words in the forum. */
	reports: number[];
	/** Others about the same words, which stay open: only an admin may answer them. */
	leftOpen?: number[];
}
/** The account that was acted on, when there is one. */
type Done = Promise<string | undefined>;

const roomOf = (env: ActEnv, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));

/** An admin stops being one before anyone can do this to their account. */
async function refuseAdmin(env: ActEnv, url: URL, id: string, why: string): Promise<void> {
	const user = await userStub(env, id).profile();
	if (user && (await isAdminAccount(env, url, user))) throw new Refused(why, 409);
}

async function suspend({ env, url, now, act }: Acting): Done {
	const id = act.account!;
	const user = userStub(env, id);
	await refuseAdmin(
		env,
		url,
		id,
		'Admins can’t be suspended. An owner removes them from the team first.'
	);
	if (!isReportRule(act.rule)) throw new Refused('Bad request', 400);
	const { rule, reason = '' } = act;
	await user.moderate({ suspend: { until: endOf(act, now), rule, reason, at: now } });
	// Where it is now: out of the call, and its own game off Public games.
	for (const code of await friendBook(env, id).rooms(now, true)) {
		await roomOf(env, code)
			.byAdmin({ suspended: id })
			.catch((error: unknown) => console.error('Suspended: a room not told', String(error)));
	}
	await lookAgainFor(env, id);
	return id;
}

const endOf = ({ action, days = null }: ActRequest, now: number): number | null =>
	action === 'give-pro' || action === 'give-group'
		? givenUntil(days as GivenDays, now)
		: days && now + days * DAY_MS;

async function onRoom({ env, act }: Acting): Done {
	const done = await roomOf(env, act.room!).byAdmin(act.action as 'end-listing' | 'close-room');
	if (!done) throw new Refused(GONE, 404);
	return done.account;
}

/** Renames, deletes or keeps a reported group; its owner is the account acted on. */
async function onGroup({ env, now, admin, act }: Acting): Done {
	const code = act.group!;
	const group = friendGroup(env, code);
	const held = await group.standing();
	if (!held || (held.closing && act.action !== 'keep-group')) throw new Refused(GONE, 404);
	const { owner, name } = held.info;
	if (act.action === 'keep-group') {
		if (!held.closing) throw new Refused(NOT_CLOSED, 409);
		await reopenGroup(env, code);
		return owner;
	}
	if (act.action === 'rename-group') {
		await group.rename(act.name!);
		await tellDiscord(env, [code]);
		return owner;
	}
	const others = (await group.members()).filter((id) => id !== owner);
	await closeGroup(env, code, { at: now, until: erasedAt(now), by: admin, rule: act.rule });
	// The members hear it closed; which rule, and why, is told to the owner alone.
	await Promise.all(
		others.map((id) => userStub(env, id).moderate({ tell: { at: now, closedGroup: name } }))
	);
	return owner;
}

/** The open reports of an account's Workshop items and of the call recordings kept for it. */
async function theirThings(env: ActEnv, account: string) {
	const open = await reportBox(env).openThings();
	const items = open.flatMap(({ item }) => item ?? []);
	const theirs = new Set(
		(items.length ? ((await workshop(env)?.named(items)) ?? []) : [])
			.filter(({ author }) => author === account)
			.map(({ id }) => id)
	);
	const recordings: number[] = [];
	for (const { report, recording } of open) {
		if (recording && (await ownerOfRecording(env.RECORDINGS, recording)) === account)
			recordings.push(report);
	}
	return { items: [...theirs], recordings };
}

/** Deletes a reported message, or the whole recording, which must be gone before the rest. */
async function takeDownReported(acting: Acting, report: number, account: string): Promise<void> {
	const one = { ...acting, act: { ...acting.act, report } };
	const message = await reportBox(acting.env).message(report);
	if (!message || message.deleted || reportedThing(message) !== 'recording')
		return deleteReported(one, account);
	await deleteRecording(one);
	await reportBox(acting.env).addLog({
		...lineOf(one, account),
		action: 'delete-recording',
		reason: one.act.reason
	});
}

/**
 * Closes an account, which is erased a week later. What it was reported for is deleted for good
 * first, and for the worst rules everything still reported, its profile and its pictures online
 * too, so that an undo never brings that back. Other reported Workshop items come back hidden,
 * for an admin to decide about.
 */
async function closeOne(acting: Acting): Done {
	const { env, url, now, admin, act } = acting;
	const id = act.account!;
	await refuseAdmin(
		env,
		url,
		id,
		'Admins can’t be deleted. An owner removes them from the team first.'
	);
	const kept = await readyToGo(env, url, id);
	if (kept) throw new Refused(kept, 502);
	const worst = act.rule === 'minors' || act.rule === 'intimate';
	const open = (await reportBox(env).aboutAccount(id)).filter((r) => !isClosedStatus(r.status));
	const { items, recordings } = await theirThings(env, id);
	const reported = new Set([
		act.report,
		...(worst ? [...open.map((r) => r.id), ...recordings] : [])
	]);
	for (const report of reported) {
		if (report !== undefined) await takeDownReported(acting, report, id);
	}
	const store = workshop(env);
	for (const item of store ? items : []) {
		await asAdmin(env, store!, admin, item, worst ? 'item-removed' : 'item-hidden', () =>
			worst
				? withDrafts(env, [item], () => store!.remove(admin, item, true))
				: store!.hide(item, true)
		);
	}
	if (worst) {
		await clearProfile(acting);
		await userStub(env, id).clearTablePictures();
	}
	await closeAccount(env, id, { at: now, until: erasedAt(now), by: admin, rule: act.rule });
	return id;
}

async function keepAccount({ env, now, act }: Acting): Done {
	if ((await userStub(env, act.account!).standing()).state !== 'closed')
		throw new Refused(NOT_CLOSED, 409);
	await reopenAccount(env, act.account!, now);
	return act.account;
}

async function clearProfile({ env, now, act }: Acting): Done {
	await userStub(env, act.account!).clearLook(now);
	await directoryStub(env)?.setCredit(act.account!, null);
	await directoryStub(env)?.setShowcase(act.account!, false);
	return act.account;
}

/** Takes down the message a report is about, for everyone. */
async function deleteMessage({ env, act }: Acting): Done {
	const box = reportBox(env);
	const message = await box.message(act.report!);
	const thing = message && reportedThing(message);
	if (!message || message.deleted || thing === 'recording' || thing === 'stream' || !env.DATA)
		throw new Refused(GONE, 404);
	// Set aside with the rest of it, so there is nothing to take down until it is back.
	const writer = (await box.answering(act.report!))?.about?.account;
	if (writer && (await userStub(env, writer).standing()).state === 'closed')
		throw new Refused('Their account is closed, so nobody can see it.', 409);
	const told = await env.DATA.takeDownMessage(message.chat, message.line);
	await box.messageDeleted(act.report!);
	// One, not a list, while the shared data Worker is older than this app.
	for (const each of [told].flat()) await tellAll(env, each);
	return writer;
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
	if (!taken) throw new Refused('Recordings are off on this server', 503);
	await box.messageDeleted(act.report!);
	return taken.owner;
}

/** Ends the stream a report is about; its account is the streamer's, when they had one. */
async function endStream({ env, act }: Acting): Done {
	const box = reportBox(env);
	const message = await box.message(act.report!);
	if (!message || message.deleted || reportedThing(message) !== 'stream')
		throw new Refused(GONE, 404);
	if (!(await endReportedStream(env, message.line)))
		throw new Refused('That stream is over, or on another site', 409);
	await box.messageDeleted(act.report!);
	return (await box.answering(act.report!))?.about?.account;
}

async function givePro({ env, now, act }: Acting): Done {
	const { reason = '' } = act;
	const until = endOf(act, now);
	await userStub(env, act.account!).moderate({ give: { until, reason, at: now } });
	return act.account;
}

async function giveGroup({ env, now, act }: Acting): Done {
	const { reason = '', count = 1 } = act;
	// With no time said, those it has go on until the day they had.
	const before = act.days === undefined && (await friendGroup(env, act.group!).licenses(now));
	if (before === undefined) throw new Refused('Choose how long they last.', 409);
	const until = before ? before.until : endOf(act, now);
	const licenses = { count, until, reason, at: now };
	const done = await giveLicenses(env, act.group!, licenses);
	if (done === 'missing') throw new Refused(GONE, 404);
	if (done === 'held')
		throw new Refused('More people hold one than that. Take some back first.', 409);
	await reportBox(env).groupLicensed(act.group!, true);
	return undefined;
}

async function deletePost({ env, post }: Acting): Done {
	const account = post && (await forum(env)?.accountOf(post.n, post.reply));
	if (!account || !(await forum(env)?.remove(post.n, post.reply))) throw new Refused(GONE, 404);
	if (!post.reply) await reportBox(env).removePost(post.n);
	return account;
}

/** Shows what reports hid again. */
async function putBack({ env, post }: Acting): Done {
	const account = post && (await forum(env)?.keep(post, true));
	if (!account) throw new Refused('It is not hidden any more.', 409);
	return account;
}

/** Whether it takes away the words a report is about. */
const deletes = ({ action, deleteMessage }: ActRequest) =>
	action === 'delete-message' || action === 'delete-post' || deleteMessage === true;
/** Whether it settles what to do about those words, so every report of them is answered. */
const settles = (act: ActRequest) =>
	deletes(act) || act.action === 'put-back' || act.action === 'nothing';

/**
 * What it is about in the forum, and the reports it answers: three people's reports hide a post,
 * and one look at it answers all three.
 */
export async function answers(
	env: ActEnv,
	act: ActRequest
): Promise<Pick<Acting, 'post' | 'reports'>> {
	const own = act.report === undefined ? [] : [act.report];
	const box = reportBox(env);
	// A deleted group leaves nothing for its other reports to act on.
	if (act.action === 'delete-group') {
		const open = await box.openAboutGroup(act.group!);
		return { reports: [...new Set([...own, ...open])] };
	}
	const message = act.report === undefined ? undefined : await box.message(act.report);
	const post = act.post
		? reportedPost(FORUM_CHAT, act.post)
		: message && reportedPost(message.chat, message.line);
	if (!post || !settles(act)) return { post, reports: own };
	const same = await box.openAbout({ chat: FORUM_CHAT, line: forumLine(post) });
	return { post, reports: [...new Set([...own, ...same])] };
}

async function hideItem({ env, act }: Acting): Done {
	const store = workshop(env);
	// Asked first: a report says who sent it, never whose item it is.
	const owner = (await store?.named([act.item!]))?.[0]?.author;
	if (!store || !(await store.hide(act.item!, true))) throw new Refused(GONE, 404);
	return owner;
}

const PERFORM: Record<AdminAction, (acting: Acting) => Done> = {
	suspend,
	lift: async ({ env, act }) => {
		await userStub(env, act.account!).moderate({ lift: true });
		return act.account;
	},
	'clear-profile': clearProfile,
	'remove-username': async ({ env, act }) => {
		const { old } = await userStub(env, act.account!).clearUsername();
		if (old !== null) await nameStub(env, usernameKey(old)).release(act.account!);
		return act.account;
	},
	'give-pro': givePro,
	'take-pro': async ({ env, act }) => {
		await userStub(env, act.account!).moderate({ takeBack: true });
		return act.account;
	},
	'give-group': giveGroup,
	'take-group': async ({ env, act }) => {
		if (!(await takeLicenses(env, act.group!))) throw new Refused(GONE, 404);
		await reportBox(env).groupLicensed(act.group!, false);
		return undefined;
	},
	'delete-account': closeOne,
	'keep-account': keepAccount,
	'end-listing': onRoom,
	'close-room': onRoom,
	'rename-group': onGroup,
	'delete-group': onGroup,
	'keep-group': onGroup,
	'delete-message': deleteMessage,
	'delete-recording': deleteRecording,
	'end-stream': endStream,
	'delete-post': deletePost,
	'put-back': putBack,
	'hide-item': hideItem,
	nothing: async ({ env, act }) => {
		if (!(await reportBox(env).answering(act.report!))) throw new Refused(GONE, 404);
		return undefined;
	}
};

/** What the person whose account it is hears of it. */
function noticeOf({ act, now, reports }: Acting): NewNotice | undefined {
	const { action, rule, reason } = act;
	// They asked for it, so they know.
	if (action === 'nothing' || rule === 'asked') return undefined;
	// Emailed: a closed account opens no app, and one that is open again may not know to.
	if (action === 'delete-account' || action === 'keep-account') return undefined;
	// Whoever holds a license hears of it from the group (friends/licenses.ts).
	if (action === 'give-group' || action === 'take-group') return undefined;
	return {
		at: now,
		action: action satisfies ToldAction,
		...(rule && { rule }),
		...(reason && { reason }),
		...(reports.length > 0 && { reported: true }),
		...((action === 'suspend' || action === 'give-pro') && { until: endOf(act, now) })
	};
}

/** What is emailed as well: what they may not open the app to find out. */
function emailOf({ act, now }: Acting, to: string): Email | undefined {
	const { action, rule, reason = '' } = act;
	const reported = act.report !== undefined;
	if (action === 'suspend' && isReportRule(rule)) {
		return suspendedEmail(to, { until: endOf(act, now), rule, reason }, reported);
	}
	if (action === 'keep-account') return keptEmail(to);
	return action === 'delete-account'
		? deletedEmail(to, rule, reason, reported, erasedAt(now))
		: undefined;
}

/** Closes the reports this answers and tells each one's sender, the first time only. */
async function answerReports(
	{ env, act, now, post, reports, leftOpen = [] }: Acting,
	about: string | undefined
): Promise<void> {
	const box = reportBox(env);
	const acted = act.action !== 'nothing' && act.action !== 'put-back';
	for (const id of leftOpen) if (deletes(act)) await box.messageDeleted(id);
	for (const id of reports) {
		if (post && deletes(act)) await box.messageDeleted(id);
		const report = await box.answering(id);
		if (!report?.open) continue;
		await box.setStatus(id, acted ? 'done' : 'declined');
		if (report.sender && report.sender !== about) {
			await userStub(env, report.sender).moderate({ tell: { at: now, report: id, acted } });
		}
	}
}

/** An account as it is, or, with `closed`, as it was when an admin closed it. */
async function profileNow(env: ActEnv, id: string, closed: boolean) {
	const standing = await userStub(env, id).standing();
	return standing.state === 'open' || (closed && standing.state === 'closed')
		? standing.user
		: undefined;
}

const lineOf = ({ now, admin, moderator, act }: Acting, account: string | undefined) => ({
	at: now,
	admin,
	...(moderator && { moderator }),
	...(account && { account }),
	report: act.report,
	rule: act.rule
});

/** Deletes the reported words as well as what else is done; gone already is as good. */
async function deleteReported(acting: Acting, account: string | undefined): Promise<void> {
	try {
		await deleteMessage(acting);
	} catch (error) {
		if (error instanceof Refused) return;
		throw error;
	}
	await reportBox(acting.env).addLog({
		...lineOf(acting, account),
		action: 'delete-message',
		reason: acting.act.reason
	});
}

/** Does it, writes it down, then tells everyone who should hear. */
export async function perform(acting: Acting, { user }: AdminSession): Promise<ActDone> {
	const { env, url, now, act } = acting;
	const profile =
		act.account && (await profileNow(env, act.account, act.action === 'keep-account'));
	if (act.account && !profile) throw new Refused(GONE, 404);
	const account = await PERFORM[act.action](acting);

	const line = lineOf(acting, account);
	const box = reportBox(env);
	await box.addLog({
		...line,
		action: act.action === 'hide-item' ? 'item-hidden' : act.action,
		room: act.room,
		group: act.group,
		item: act.item,
		count: act.count,
		reason: act.reason,
		days: act.days
	});
	// The suspension's own notice covers it.
	if (act.deleteMessage && !isDeletion(act.action)) await deleteReported(acting, account);

	if (act.action === 'nothing' && acting.post) {
		// No rule broken, so what reports hid shows again; not hidden is as good.
		const writer = await forum(env)?.keep(acting.post);
		if (writer) {
			await box.addLog({ ...line, account: writer, action: 'put-back' });
			await userStub(env, writer).moderate({ tell: { at: now, action: 'put-back' } });
		}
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
	if (isDeletion(act.action)) {
		// Only the id: a name in every admin's mailbox would outlast what was erased. Theirs shows it.
		const what = act.group ? { group: act.group } : { account: act.account! };
		await emailAdmins(env, url, (to) =>
			adminDeletedEmail(to, what, user.username, act.rule, erasedAt(now))
		);
	}
	await answerReports(acting, account);
	return { emailed };
}

/**
 * Runs a deletion, which counts towards the admin's hour and day (admin-turns.ts). One too many
 * is refused, written down, and the other admins hear of it.
 */
async function inTurn<T>(
	env: ActEnv,
	url: URL,
	{ userId: admin, user }: AdminSession,
	now: number,
	work: () => Promise<T>
): Promise<T> {
	const box = reportBox(env);
	const turn = await box.takeDeletion(admin, now);
	if (!turn.ok) {
		if (turn.tell) {
			await box.addLog({ at: now, admin, action: 'delete-stopped' });
			await emailAdmins(env, url, (to) => adminStoppedEmail(to, user.username));
		}
		throw new Refused('You’ve deleted as many as you can for now. Try again later.', 429);
	}
	try {
		return await work();
	} catch (error) {
		// Refused is before anything went; a deletion that broke off halfway still counts.
		if (error instanceof Refused) await box.returnDeletion(turn.id);
		throw error;
	}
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
	const ids = new Set(lines.flatMap(({ admin, account }) => [admin ?? [], account ?? []].flat()));
	const names = new Map(
		await Promise.all(
			[...ids].map(async (id): Promise<[string, string | null]> => {
				const profile = await profileNow(env, id, true);
				return [id, profile ? (profile.username ?? '') : null];
			})
		)
	);
	const codes = new Set(lines.flatMap(({ group }) => group ?? []));
	const groups = new Map(
		await Promise.all(
			[...codes].map(async (code): Promise<[string, string | null]> => [
				code,
				(await friendGroup(env, code).standing())?.info.name ?? null
			])
		)
	);
	const items = await workshop(env)
		?.named([...new Set(lines.flatMap(({ item }) => item ?? []))])
		.catch(() => []);
	const itemNames = new Map(items?.map(({ id, name }) => [id, name]));
	const posts = new Set(lines.flatMap(({ post }) => post ?? []));
	const titles = new Map(
		await Promise.all(
			[...posts].map(async (n): Promise<[number, string | null]> => [
				n,
				(await forum(env)?.reported({ n }))?.title || null
			])
		)
	);
	return {
		lines: lines.map((line): LogLine => ({
			...line,
			...(line.admin && { adminName: names.get(line.admin) ?? null }),
			...(line.item && { itemName: itemNames.get(line.item) ?? null }),
			...(line.post && { postTitle: titles.get(line.post) ?? null }),
			...(line.account && { accountName: names.get(line.account) ?? null }),
			...(line.group && { groupName: groups.get(line.group) ?? null })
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
	const now = Date.now();
	if (isDeletion(act.action)) {
		const first = await askForCode(env, auth, (raw as { code?: unknown }).code, now);
		if (first) return first;
	}
	try {
		const work = async () => {
			const acting = { env, url, now, admin: auth.userId, act, ...(await answers(env, act)) };
			return perform(acting, auth);
		};
		const done = await (isDeletion(act.action) ? inTurn(env, url, auth, now, work) : work());
		return Response.json(done, { headers: noStore });
	} catch (error) {
		if (error instanceof Refused) return text(error.message, error.status);
		throw error;
	}
}
