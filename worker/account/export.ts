/**
 * "Download my data": everything kept for one account, wherever it is kept (Trevor, 2026-12-22,
 * from the GDPR review: a copy of your data is all of it). A new place that stores something
 * under an account adds its part here, and to `deleteAccount` (delete.ts).
 *
 * The account's documents and files, which Import data reads back (import-file.ts), are added as
 * the answer is sent (`exportAccount`, file-routes.ts); the rest is only to read. A key's
 * secret, the password and the notification keys are left out, because the file could then be
 * used to get in.
 */
import { contents, describe, friendBook } from '../friends/routes.ts';
import { suggestedEvents } from '../events/routes.ts';
import { accountGroups } from '../friends/groups.ts';
import { exportPolls } from '../friends/poll-routes.ts';
import { reportBox } from '../report-box.ts';
import { accountSchedule } from '../schedule-routes.ts';
import { forum } from '../forum/api.ts';
import { liveGameIndex } from '../live-games.ts';
import { promoBook } from '../promo/api.ts';
import type { StoredLogLine } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { surveyBook } from '../surveys/api.ts';
import { workshop } from '../workshop-api.ts';
import { webhookBook } from '../webhooks/tell.ts';
import { writtenInRooms } from '../room-chat-accounts.ts';
import { accountRecordings } from '../record/export.ts';
import { giftNames, withGiverNames } from './gift-names.ts';
import { draftsOf } from '../drafts/routes.ts';
import { directoryStub, userStub } from './objects.ts';
import type { Env } from './routes.ts';

export async function accountExport(env: Env, userId: string): Promise<object> {
	const book = friendBook(env, userId);
	const [account, friends, declined, sentScripts, profileScripts, gamesPlayed, notifications] =
		await Promise.all([
			userStub(env, userId).exportAll(),
			contents(env, userId),
			book.declined(Date.now()).then((entries) => describe(env, entries)),
			book.inbox(),
			book.published(),
			book.gamesPlayed(),
			book.pushDevices()
		]);
	const rulings = await env.DATA?.exportRulings(userId);
	// When friends were last on, and how they look, is theirs.
	const { presence, looks, counts, ...ownFriends } = friends;
	void presence;
	void looks;
	void counts;
	const [
		groups,
		scheduledGames,
		suggested,
		gameAlert,
		webhooks,
		published,
		written,
		team,
		reports,
		adminActions,
		messages,
		polls,
		posted,
		requestReplies,
		recordings,
		creditsName,
		creditsPicture,
		role,
		slowGames,
		codesUsed,
		surveys,
		usage,
		byLink
	] = await Promise.all([
		accountGroups(env, userId),
		accountSchedule(env, userId),
		suggestedEvents(env, userId),
		liveGameIndex(env).alertOf(userId),
		// Without their secrets.
		webhookBook(env, userId).list(),
		workshop(env)?.mine(userId, null),
		workshop(env)?.written(userId),
		workshop(env)?.team(userId),
		sentReports(env, userId),
		adminActionsOn(env, userId),
		env.DATA?.exportMessages(userId),
		exportPolls(env, userId),
		forum(env)?.written(userId),
		reportBox(env).requestRepliesBy(userId),
		accountRecordings(env.RECORDINGS, userId),
		directoryStub(env)?.credit(userId),
		directoryStub(env)?.showcase(userId),
		directoryStub(env)?.listedRole(userId),
		writtenInRooms(env, userId),
		promoBook(env)?.usedBy(userId),
		surveyBook(env)?.keptOf(userId),
		directoryStub(env)?.usageOf(userId),
		reportBox(env).openGiftsFrom(userId)
	]);
	const names = await giftNames(env, userId, [
		...account.gifts.received.map(({ from }) => from),
		...account.planPeople.map(({ id }) => id),
		...account.onPlans.map(({ from }) => from)
	]);
	const named = <T extends { from: string }>(it: T): T => ({ ...it, from: names.get(it.from)! });
	return {
		...(account as object),
		user: account.user && (await withGiverNames(env, account.user)),
		gifts: {
			given: account.gifts.given,
			/** Those behind a link: who for, what it wrote and whether it was used, never by whom. */
			byLink: byLink.map(({ way, forWhom, message, at, months, usedBy }) => {
				return { way, for: forWhom, message, at, months, used: usedBy !== null };
			}),
			received: account.gifts.received.map(named)
		},
		creditsName: creditsName ?? null,
		creditsPicture: Boolean(creditsPicture),
		// Without who gave it.
		teamRole: role ? { role: role.role, at: role.at, agreed: role.agreed } : null,
		/** What it used each month, as admins see it (usage/book.ts). */
		usage: usage ?? [],
		planPeople: account.planPeople.map(({ id, at }) => ({ username: names.get(id)!, at })),
		onPlans: account.onPlans.map(named),
		rulings: rulings ?? {},
		friends: {
			...ownFriends,
			declined,
			sentScripts,
			profileScripts,
			gamesPlayed,
			notifications
		},
		groups,
		polls,
		scheduledGames,
		suggestedEvents: suggested,
		gameAlert,
		webhooks,
		workshop: {
			...(published ?? { published: [], favourites: [] }),
			...(written ?? {
				reviews: [],
				issues: [],
				credits: [],
				following: [],
				countedAchievements: { since: null, sets: {} }
			}),
			team: team ?? [],
			drafts: await draftsOf(env, published?.published ?? [])
		},
		reports,
		requestReplies,
		adminActions,
		messages: messages ?? [],
		slowGames,
		codesUsed: codesUsed ?? [],
		/** Gifts for finishing one, and answers it put its name to; any other has nobody's name. */
		surveys: surveys ?? { gifts: [], answers: [] },
		forum: posted ?? { posts: [], replies: [] },
		...(recordings && { recordings })
	};
}

/**
 * What admins did about the account, newest first, without which admin it was. A picture of theirs
 * that was reported as child abuse reads as any other removal, as in the notice they were given
 * (worker/pictures/routes.ts): they must not learn from us that it was reported.
 */
/** A code's name, which only admins see, is the reason on its lines in the log. */
const PRIVATE_REASON: readonly StoredLogLine['action'][] = ['code-given', 'code-not-given'];

async function adminActionsOn(env: Env, userId: string): Promise<object[]> {
	const box = reportBox(env);
	const [log, locked] = await Promise.all([box.log(userId), box.lockedAndTold(userId)]);
	const removed = locked.map((at) => ({ at, action: 'picture-removed', rule: 'sexual' }));
	return [
		...log.map(({ at, action, item, post, rule, reason, days }) => ({
			at,
			action,
			item,
			post,
			rule,
			reason: PRIVATE_REASON.includes(action) ? undefined : reason,
			days
		})),
		...removed
	].sort((a, b) => b.at - a.at);
}

/** The reports the account sent, each with its script and game when it had one. */
async function sentReports(env: Env, userId: string): Promise<object[]> {
	const box = reportBox(env);
	const reports = [];
	for (const { userId: sender, hasScript, hasGame, ...report } of await box.sentBy(userId)) {
		void sender;
		const script = hasScript ? (await box.script(report.id))?.script : undefined;
		const game = hasGame ? (await box.game(report.id))?.game : undefined;
		reports.push({ ...report, ...(script && { script }), ...(game && { game }) });
	}
	return reports;
}
