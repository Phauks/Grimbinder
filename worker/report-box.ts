/**
 * Where reports and admins are kept. With `DATA` bound, in the shared data Worker
 * (worker/shared-data.ts), so production and every preview see the same reports and admins
 * (Trevor, 2026-10-19: "I would prefer it all uses the same"). Without it, this Worker's own
 * object, as before; REPORTS stays bound either way, so its data is never deleted.
 */
import { DurableObject } from 'cloudflare:workers';
import {
	isClosedStatus,
	PRIVATE_REPORT_KINDS,
	reportedThing,
	REPORT_OPTIONAL_FIELDS,
	type MessageRef,
	type Report,
	type ReportDraft,
	type ReportStatus,
	type ReportSubject
} from '../src/lib/core/protocol/reports/reports-protocol.ts';
import type { StoredLogLine } from '../src/lib/core/protocol/admin/act-protocol.ts';
import type { AccountReport } from '../src/lib/core/protocol/account/admin-accounts-protocol.ts';
import type { ReportRule } from '../src/lib/core/protocol/reports/report-rules.ts';
import { normaliseEmail } from '../src/lib/core/protocol/account/account-protocol.ts';
import { readFile, writeFile } from './copies/files.ts';
import type { ForumWriter } from '../src/lib/core/forum/forum.ts';
import { addRows, rowsOf, type Row as AnyRow } from './copies/rows.ts';
import * as requests from './requests.ts';
import * as trials from './payments/trial-records.ts';
import * as pictures from './pictures/book.ts';
import * as turns from './admin-turns.ts';
import type {
	PictureState,
	PictureVerdict
} from '../src/lib/core/protocol/pictures/picture-check.ts';
import { remote, type DataBinding } from './shared-data.ts';

export interface ReportBoxEnv {
	REPORTS: DurableObjectNamespace<ReportBox>;
	DATA?: DataBinding;
	/**
	 * Comma-separated sign-in emails of the admins (Trevor, 2026-10-22: "set it in Cloudflare";
	 * admin is inherent by user type, nothing to manage in the app). Set as a secret on the
	 * Worker holding the reports, `grim-games-data`, so it stays out of this public repo and
	 * survives deploys.
	 */
	ADMIN_EMAILS?: string;
	/** Where reports are copied every night; only the shared data Worker binds it. */
	COPIES?: R2Bucket;
}

/** Whether `email` is one of the comma-separated `list`. */
export function listedAdmin(list: string | undefined, email: string | undefined): boolean {
	const wanted = normaliseEmail(email);
	if (!wanted || !list) return false;
	return list.split(',').some((entry) => normaliseEmail(entry) === wanted);
}

/** The one ReportBox there is. */
const ALL = 'all';

/** Stored reports stop growing here; the oldest finished ones make room first. */
const MAX_STORED = 5000;

interface Row extends Record<string, SqlStorageValue> {
	id: number;
	kind: string;
	title: string;
	body: string;
	details: string | null;
	contact: string | null;
	page: string | null;
	build: string | null;
	device: string | null;
	status: string;
	created_at: number;
	user_id: string | null;
	script_name: string | null;
	has_script: number;
	has_game: number;
	message: string | null;
	about: string | null;
	rule: string | null;
	post: number | null;
}

/** What a report is about, as it was when the report came (report-about.ts). */
export type StoredAbout = Omit<ReportSubject, 'account'> & {
	/** The id of the account that answers for it. */
	account?: string;
};

/** A listed report before its accounts are looked up (reports.ts). */
export type StoredReport = Omit<Report, 'about'> & {
	userId?: string;
	about?: StoredAbout;
	/** The forum post it was sent with, which has its words (requests.ts). */
	post?: number;
};

/** An account that is gone is no longer named in what a report is about. */
function withoutAccount({ kind, id, name }: StoredAbout): StoredAbout {
	return kind === 'account' ? { kind, id: '', name: '' } : { kind, id, name };
}

/** At most this many reports an hour are emailed to the admins; the menu counts them all. */
const ALERTS_PER_HOUR = 10;
const HOUR_MS = 60 * 60 * 1000;
const PRIVATE_KINDS = PRIVATE_REPORT_KINDS.map((kind) => `'${kind}'`).join(', ');

/** The message between accounts a report is about, with its words when the report came. */
export interface ReportedMessage extends MessageRef {
	text: string;
	deleted?: true;
}

/** What a report says about who sent it, emptied when their account is gone. */
const SENDER_COLUMNS = [
	'user_id',
	'contact',
	'details',
	'device',
	'script',
	'script_name',
	'game'
] as const;

/**
 * Every report, in one SQLite Durable Object (`idFromName('all')`).
 * Durable Objects rather than D1, like accounts and shared scripts. Kept apart from
 * reports.ts so the shared data Worker can hold it without the app's routes.
 */
export class ReportBox extends DurableObject<ReportBoxEnv> {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: ReportBoxEnv) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		// admin_users held admins added in the app until 2026-10-22; no longer read, never dropped.
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS admin_users (
				user_id TEXT PRIMARY KEY,
				added_at INTEGER NOT NULL
			);
			CREATE TABLE IF NOT EXISTS reports (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				kind TEXT NOT NULL,
				title TEXT NOT NULL,
				body TEXT NOT NULL,
				details TEXT,
				contact TEXT,
				page TEXT,
				build TEXT,
				device TEXT,
				status TEXT NOT NULL DEFAULT 'new',
				created_at INTEGER NOT NULL
			);
		`);
		// What admins did (act-protocol.ts), each a StoredLogLine as JSON, kept a year (dropLog).
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS admin_log (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				at INTEGER NOT NULL,
				line TEXT NOT NULL
			);
		`);
		// Player groups given Pro licenses, by code; the group holds the rest (friends/licenses.ts).
		this.sql.exec('CREATE TABLE IF NOT EXISTS licensed_group (code TEXT PRIMARY KEY)');
		this.sql.exec(trials.TRIAL_RECORD_TABLES);
		pictures.openPictureTables(this.sql);
		// Gifts of Pro not paid for yet when their buyer's account went, by our own random id for
		// the order and nothing else, for a month (account/delete.ts, payments/gifts.ts).
		this.sql.exec(
			'CREATE TABLE IF NOT EXISTS gift_left (id TEXT PRIMARY KEY, at INTEGER NOT NULL)'
		);
		// The sending account (Trevor, 2026-10-19: filter reports by user). Reports stored
		// before it, and those sent signed out, have none.
		const columns = this.sql.exec<{ name: string }>('PRAGMA table_info(reports)').toArray();
		if (!columns.some((c) => c.name === 'user_id')) {
			this.sql.exec('ALTER TABLE reports ADD COLUMN user_id TEXT');
		}
		// The script it was sent from (Trevor, 2026-10-22), as TPI's JSON, and its name.
		if (!columns.some((c) => c.name === 'script')) {
			this.sql.exec('ALTER TABLE reports ADD COLUMN script TEXT');
			this.sql.exec('ALTER TABLE reports ADD COLUMN script_name TEXT');
		}
		// The app's own id for each report (outbox.svelte.ts): a report resent after a dropped
		// connection is stored once. Older reports and older apps have none.
		// The game it was sent from, when the Storyteller turned it on (Trevor, 2026-10-30).
		if (!columns.some((c) => c.name === 'game')) {
			this.sql.exec('ALTER TABLE reports ADD COLUMN game TEXT');
		}
		// The message it is about (2026-12-22), as `ReportedMessage` JSON.
		if (!columns.some((c) => c.name === 'message')) {
			this.sql.exec('ALTER TABLE reports ADD COLUMN message TEXT');
		}
		// What it is about, as `StoredAbout` JSON, and the rule broken (the Dec 22 admin review).
		if (!columns.some((c) => c.name === 'about')) {
			this.sql.exec('ALTER TABLE reports ADD COLUMN about TEXT');
			this.sql.exec('ALTER TABLE reports ADD COLUMN rule TEXT');
		}
		// When it was closed, for `dropClosed`; one closed before this was kept counts from its start.
		if (!columns.some((c) => c.name === 'closed_at')) {
			this.sql.exec('ALTER TABLE reports ADD COLUMN closed_at INTEGER');
		}
		if (!columns.some((c) => c.name === 'send_id')) {
			this.sql.exec('ALTER TABLE reports ADD COLUMN send_id TEXT');
		}
		this.sql.exec(
			'CREATE UNIQUE INDEX IF NOT EXISTS reports_send_id ON reports (send_id) WHERE send_id IS NOT NULL'
		);
		requests.requestTables(this.sql);
		turns.turnTables(this.sql);
	}

	async add(
		draft: ReportDraft,
		now: number,
		userId?: string,
		message?: ReportedMessage,
		about?: StoredAbout,
		post?: number
	): Promise<number | undefined> {
		// Sent before, and the answer was lost on the way back: the same report, not a new one.
		if (draft.sendId) {
			const sent = this.sql
				.exec<{ id: number }>('SELECT id FROM reports WHERE send_id = ?', draft.sendId)
				.toArray()[0];
			if (sent) return sent.id;
		}
		const count = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM reports').one().n;
		if (count >= MAX_STORED) {
			this.sql.exec(
				`DELETE FROM reports WHERE id IN (SELECT id FROM reports
				 WHERE status IN ('done', 'declined') ORDER BY id LIMIT ?)`,
				count - MAX_STORED + 1
			);
			requests.dropReplies(this.sql);
			const left = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM reports').one().n;
			if (left >= MAX_STORED) return undefined;
		}
		return this.sql
			.exec<{ id: number }>(
				`INSERT INTO reports (kind, title, body, details, contact, page, build, device, created_at,
				 user_id, script, script_name, send_id, game, message, about, rule, post)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
				draft.kind,
				// The forum has a post's words.
				post === undefined ? draft.title : '',
				post === undefined ? draft.body : '',
				draft.details ?? null,
				draft.contact ?? null,
				draft.page ?? null,
				draft.build ?? null,
				draft.device ?? null,
				now,
				userId ?? null,
				draft.script ?? null,
				draft.script ? (draft.scriptName ?? null) : null,
				draft.sendId ?? null,
				draft.game ?? null,
				message ? JSON.stringify(message) : null,
				about ? JSON.stringify(about) : null,
				draft.rule ?? null,
				post ?? null
			)
			.one().id;
	}

	/**
	 * Newest first, each with its sending account's id. `fromAccounts`: only those sent while
	 * signed in (what a non-admin may read). Scripts are left out (`script`). `withScripts`:
	 * include whether each has one and its name; an app from before scripts doesn't ask, as it
	 * wouldn't keep them from other readers (the data Worker deploys from beta before main).
	 * `withGames`: include whether each has a game (`game`), asked for the same way.
	 * `withMessages`: include what each is about and the words of its message, for the admins only.
	 */
	async list(
		fromAccounts = false,
		withScripts = false,
		withGames = false,
		withMessages = false
	): Promise<StoredReport[]> {
		return this.#rows(
			fromAccounts ? 'WHERE user_id IS NOT NULL' : '',
			[],
			withScripts,
			withGames,
			withMessages
		);
	}

	/** Every report the account sent, for "Download my data". */
	async sentBy(userId: string): Promise<StoredReport[]> {
		return this.#rows('WHERE user_id = ?', [userId], true, true);
	}

	/**
	 * The account was deleted: what it sent goes. An open report about a Workshop item or harmful
	 * content stays, so what it is about can't outlast it, without anything saying who sent it.
	 * Reports about the account stay too, and no longer say which account it was.
	 */
	async forget(userId: string): Promise<void> {
		trials.endTrial(this.sql, userId);
		this.sql.exec(
			`DELETE FROM reports WHERE user_id = ?
			 AND (kind NOT IN ('workshop', 'removal') OR status IN ('done', 'declined'))`,
			userId
		);
		this.sql.exec(
			`UPDATE reports SET ${SENDER_COLUMNS.map((name) => `${name} = NULL`).join(', ')}
			 WHERE user_id = ?`,
			userId
		);
		this.sql.exec('DELETE FROM request_reply WHERE account = ?', userId);
		requests.dropReplies(this.sql);
		const named = this.sql
			.exec<{ id: number; about: string }>(
				"SELECT id, about FROM reports WHERE json_extract(about, '$.account') = ?",
				userId
			)
			.toArray();
		pictures.dropUnasked(this.sql);
		pictures.forgetTold(this.sql, userId);
		for (const { id, about } of named) {
			const left = withoutAccount(JSON.parse(about) as StoredAbout);
			this.sql.exec('UPDATE reports SET about = ? WHERE id = ?', JSON.stringify(left), id);
		}
	}

	/** Reports of harm, security problems and Workshop items not closed yet. */
	async openPrivate(): Promise<number> {
		return this.sql
			.exec<{ n: number }>(
				`SELECT COUNT(*) AS n FROM reports
				 WHERE kind IN (${PRIVATE_KINDS}) AND status NOT IN ('done', 'declined')`
			)
			.one().n;
	}

	/**
	 * The admins' addresses to tell of the report stored as `id` at `now`: none for one sent
	 * again, for the kinds everyone reads, or once `ALERTS_PER_HOUR` came in the last hour.
	 */
	async adminsToTell(id: number, now: number): Promise<string[]> {
		const recent = this.sql
			.exec<{ id: number; created_at: number }>(
				`SELECT id, created_at FROM reports WHERE kind IN (${PRIVATE_KINDS}) AND created_at > ?`,
				now - HOUR_MS
			)
			.toArray();
		const isNew = recent.some((row) => row.id === id && row.created_at === now);
		return !isNew || recent.length > ALERTS_PER_HOUR ? [] : this.adminEmails();
	}

	/** Every admin's address, to tell them of an admin key. */
	async adminEmails(): Promise<string[]> {
		const listed = (this.env.ADMIN_EMAILS ?? '').split(',').map(normaliseEmail);
		return listed.filter((email): email is string => !!email);
	}

	#rows(
		where: string,
		values: SqlStorageValue[],
		withScripts: boolean,
		withGames: boolean,
		withMessages = false
	): StoredReport[] {
		return this.sql
			.exec<Row>(
				`SELECT id, kind, title, body, details, contact, page, build, device, status, created_at,
				 user_id, script_name, script IS NOT NULL AS has_script, game IS NOT NULL AS has_game,
				 message, about, rule, post
				 FROM reports ${where} ORDER BY id DESC`,
				...values
			)
			.toArray()
			.map((row) => {
				const report: StoredReport = {
					id: row.id,
					kind: row.kind as Report['kind'],
					title: row.title,
					body: row.body,
					status: row.status as ReportStatus,
					createdAt: row.created_at
				};
				for (const key of REPORT_OPTIONAL_FIELDS) {
					if (key === 'scriptName' && !withScripts) continue;
					const value = row[key === 'scriptName' ? 'script_name' : key];
					if (value !== null) report[key] = value;
				}
				if (row.rule) report.rule = row.rule as ReportRule;
				if (withScripts && row.has_script) report.hasScript = true;
				if (withGames && row.has_game) report.hasGame = true;
				if (withMessages && row.message) {
					const { text, deleted, ...ref } = JSON.parse(row.message) as ReportedMessage;
					const about = reportedThing(ref);
					report.message = {
						text,
						...(deleted ? { deleted } : {}),
						...(about ? { about } : {})
					};
				}
				if (withMessages && row.about) report.about = JSON.parse(row.about) as StoredAbout;
				if (row.user_id !== null) report.userId = row.user_id;
				if (row.post !== null) report.post = row.post;
				return report;
			});
	}

	/** A report's script and its sending account's id; undefined when it has no script. */
	async script(id: number): Promise<{ script: string; userId?: string } | undefined> {
		const row = this.sql
			.exec<{ script: string | null; user_id: string | null }>(
				'SELECT script, user_id FROM reports WHERE id = ?',
				id
			)
			.toArray()[0];
		if (!row?.script) return undefined;
		return row.user_id === null
			? { script: row.script }
			: { script: row.script, userId: row.user_id };
	}

	/** A report's game file and its sending account's id; undefined when it has no game. */
	async game(id: number): Promise<{ game: string; userId?: string } | undefined> {
		const row = this.sql
			.exec<{ game: string | null; user_id: string | null }>(
				'SELECT game, user_id FROM reports WHERE id = ?',
				id
			)
			.toArray()[0];
		if (!row?.game) return undefined;
		return row.user_id === null ? { game: row.game } : { game: row.game, userId: row.user_id };
	}

	/** The message a report is about; undefined when it is about none. */
	async message(id: number): Promise<ReportedMessage | undefined> {
		const row = this.sql
			.exec<{ message: string | null }>('SELECT message FROM reports WHERE id = ?', id)
			.toArray()[0];
		return row?.message ? (JSON.parse(row.message) as ReportedMessage) : undefined;
	}

	/** An admin deleted the message a report is about. */
	async messageDeleted(id: number): Promise<void> {
		const message = await this.message(id);
		if (!message) return;
		this.sql.exec(
			'UPDATE reports SET message = ? WHERE id = ?',
			JSON.stringify({ ...message, deleted: true }),
			id
		);
	}

	/** Whether a report is still open, who sent it, and the account it is about. */
	async answering(
		id: number
	): Promise<{ open: boolean; sender?: string; account?: string } | undefined> {
		const [report] = this.#rows('WHERE id = ?', [id], false, false, true);
		return (
			report && {
				open: !isClosedStatus(report.status),
				...(report.userId && { sender: report.userId }),
				...(report.about?.account && { account: report.about.account })
			}
		);
	}

	/** The reports not closed yet about the same words, for one decision to answer them all. */
	async openAbout({ chat, line }: MessageRef): Promise<number[]> {
		return this.sql
			.exec<{ id: number }>(
				`SELECT id FROM reports WHERE json_extract(message, '$.chat') = ?
				 AND json_extract(message, '$.line') = ? AND status NOT IN ('done', 'declined')`,
				chat,
				line
			)
			.toArray()
			.map(({ id }) => id);
	}

	/** The open reports about the group itself, for when an admin deletes it. */
	async openAboutGroup(code: string): Promise<number[]> {
		return this.sql
			.exec<{ id: number }>(
				`SELECT id FROM reports WHERE json_extract(about, '$.kind') = 'group'
				 AND json_extract(about, '$.id') = ? AND status NOT IN ('done', 'declined')`,
				code
			)
			.toArray()
			.map(({ id }) => id);
	}

	/** Every report about the account, newest first, for its page. */
	async aboutAccount(account: string): Promise<AccountReport[]> {
		return this.#rows("WHERE json_extract(about, '$.account') = ?", [account], false, false).map(
			({ id, title, status, createdAt }) => ({ id, title, status, createdAt })
		);
	}

	/** Lists a group as given Pro licenses, or no longer. */
	async groupLicensed(code: string, on: boolean): Promise<void> {
		this.sql.exec(
			on
				? 'INSERT OR IGNORE INTO licensed_group (code) VALUES (?)'
				: 'DELETE FROM licensed_group WHERE code = ?',
			code
		);
	}

	async licensedGroups(): Promise<string[]> {
		return this.sql
			.exec<{ code: string }>('SELECT code FROM licensed_group')
			.toArray()
			.map(({ code }) => code);
	}

	/** Whether the email address behind `mail` had a free trial, and how many started since. */
	async trialsOf(mail: string, since: number): Promise<{ used: boolean; started: number }> {
		return {
			used: trials.hadTrial(this.sql, mail),
			started: trials.trialsSince(this.sql, since)
		};
	}

	async startTrial(trial: trials.NewTrial): Promise<'started' | 'known' | 'used'> {
		return trials.startTrial(this.sql, trial);
	}

	async markTrialEmail(account: string, email: trials.TrialEmail, sent: boolean): Promise<boolean> {
		return trials.markTrialEmail(this.sql, account, email, sent);
	}

	async runningTrials(): Promise<trials.RunningTrial[]> {
		return trials.runningTrials(this.sql);
	}

	async endTrial(account: string): Promise<void> {
		trials.endTrial(this.sql, account);
	}

	async dropTrialRecords(now: number): Promise<void> {
		trials.dropTrialRecords(this.sql, now);
	}

	async leaveGifts(orders: string[], now: number): Promise<void> {
		for (const id of orders) {
			this.sql.exec('INSERT OR IGNORE INTO gift_left (id, at) VALUES (?, ?)', id, now);
		}
	}

	/** Whether a gift was left behind like that, so its payment has to go back. */
	async giftLeftOver(order: string): Promise<boolean> {
		return this.sql.exec('SELECT 1 FROM gift_left WHERE id = ?', order).toArray().length > 0;
	}

	async dropLeftGifts(before: number): Promise<void> {
		this.sql.exec('DELETE FROM gift_left WHERE at < ?', before);
	}

	async addLog(line: StoredLogLine): Promise<void> {
		this.sql.exec('INSERT INTO admin_log (at, line) VALUES (?, ?)', line.at, JSON.stringify(line));
	}

	/** What admins did, newest first: all of it, or what was about one account. */
	async log(account?: string): Promise<(StoredLogLine & { id: number })[]> {
		return this.sql
			.exec<{ id: number; line: string }>(
				`SELECT id, line FROM admin_log
				 WHERE ?1 IS NULL OR json_extract(line, '$.account') = ?1 ORDER BY id DESC`,
				account ?? null
			)
			.toArray()
			.map(({ id, line }) => ({ ...(JSON.parse(line) as StoredLogLine), id }));
	}

	/** Counts one deletion by an admin before it is done, or says there have been too many. */
	async takeDeletion(admin: string, now: number): Promise<turns.DeletionTurn> {
		return turns.takeDeletion(this.sql, admin, now);
	}

	async returnDeletion(id: number): Promise<void> {
		turns.returnDeletion(this.sql, id);
	}

	/** Deletes what admins did before `before` (worker/time-limits.ts). */
	async dropLog(before: number): Promise<void> {
		this.sql.exec('DELETE FROM admin_log WHERE at < ?', before);
	}

	/** The requests only their writer and the admins read, the latest first. */
	async requests(asked: requests.RequestsAsked) {
		return requests.listRequests(this.sql, asked);
	}

	async request(id: number) {
		return requests.readRequest(this.sql, id);
	}

	async replyToRequest(
		id: number,
		by: ForumWriter & { account: string },
		text: string,
		now: number
	): Promise<boolean> {
		return requests.addReply(this.sql, id, by, text, now);
	}

	async editRequest(
		id: number,
		account: string,
		words: Parameters<typeof requests.editRequest>[3],
		now: number
	): Promise<boolean> {
		return requests.editRequest(this.sql, id, account, words, now);
	}

	async removeRequest(id: number, reply?: string, by?: string): Promise<boolean> {
		return requests.removeRequest(this.sql, id, reply, by);
	}

	async requestRepliesBy(account: string) {
		return requests.repliesBy(this.sql, account);
	}

	/** One report, with who sent it; for what a request was sent with. */
	async sentWith(where: { id: number } | { post: number }): Promise<StoredReport | undefined> {
		return 'post' in where
			? this.#rows('WHERE post = ?', [where.post], true, true)[0]
			: this.#rows('WHERE id = ?', [where.id], true, true)[0];
	}

	/** A post is gone from the forum: what it was sent with goes too. */
	async removePost(post: number): Promise<void> {
		this.sql.exec('DELETE FROM reports WHERE post = ?', post);
	}

	/** Deletes the requests nobody closed since `before` (worker/time-limits.ts). */
	async dropUnclosed(before: number): Promise<void> {
		requests.dropUnclosed(this.sql, before);
	}

	/** `setStatus` for an admin key, which reaches no report only the admins read. */
	async setFeedbackStatus(id: number, status: ReportStatus): Promise<boolean> {
		const open = this.#rows(`WHERE id = ? AND kind NOT IN (${PRIVATE_KINDS})`, [id], false, false);
		return open.length > 0 && this.setStatus(id, status);
	}

	async setStatus(id: number, status: ReportStatus): Promise<boolean> {
		const closedAt = isClosedStatus(status) ? Date.now() : null;
		return (
			this.sql.exec(
				'UPDATE reports SET status = ?, closed_at = ? WHERE id = ?',
				status,
				closedAt,
				id
			).rowsWritten > 0
		);
	}

	/** Deletes every report closed before `before` (worker/time-limits.ts). */
	async dropClosed(before: number): Promise<void> {
		this.sql.exec(
			`DELETE FROM reports WHERE status IN ('done', 'declined')
			 AND COALESCE(closed_at, created_at) < ?`,
			before
		);
		pictures.dropUnasked(this.sql);
		requests.dropReplies(this.sql);
	}

	async remove(id: number): Promise<boolean> {
		const gone = this.sql.exec('DELETE FROM reports WHERE id = ?', id).rowsWritten > 0;
		pictures.dropUnasked(this.sql);
		requests.dropReplies(this.sql);
		return gone;
	}

	/** What is known of a picture; undefined when it was never checked (worker/pictures/). */
	async pictureState(hash: string): Promise<PictureState | undefined> {
		return pictures.pictureState(this.sql, hash);
	}

	async pictureChecked(hash: string, state: 'fine' | 'held', now: number): Promise<PictureState> {
		return pictures.noteChecked(this.sql, hash, state, now);
	}

	/** Asks the admins about a held picture, in a report of its own. */
	async askAboutPicture(
		picture: pictures.AskedPicture,
		draft: ReportDraft,
		now: number,
		userId?: string,
		about?: StoredAbout
	): Promise<number | undefined> {
		const id = await this.add(draft, now, userId, undefined, about);
		if (id !== undefined) pictures.noteAsked(this.sql, picture, id, now);
		return id;
	}

	/** The report that already asks about a picture. */
	async askingReport(hash: string): Promise<number | undefined> {
		return pictures.askingReport(this.sql, hash);
	}

	/** The rule a removed picture broke. */
	async brokenRule(hash: string): Promise<ReportRule | undefined> {
		return pictures.brokenRule(this.sql, hash);
	}

	async isLocked(hash: string): Promise<boolean> {
		return pictures.isLocked(this.sql, hash);
	}

	async lockedAndTold(account: string): Promise<number[]> {
		return pictures.lockedAndTold(this.sql, account);
	}

	async askedPicture(report: number): Promise<{ type: string; bytes: ArrayBuffer } | undefined> {
		return pictures.askedPicture(this.sql, report);
	}

	/** Decides about a report's picture and closes it; its hash, or undefined when none waits. */
	async decidePicture(
		report: number,
		decision: PictureVerdict,
		now: number,
		about?: { sender?: pictures.PictureSender; rule?: ReportRule }
	): Promise<string | undefined> {
		const hash = pictures.decidePicture(this.sql, report, decision, now, about);
		if (hash) await this.setStatus(report, 'done');
		return hash;
	}

	/** Whether an account hears for the first time that its picture is `state`. */
	async firstTold(
		hash: string,
		account: string,
		state: PictureState,
		now: number
	): Promise<boolean> {
		return pictures.firstTold(this.sql, hash, account, state, now);
	}

	async untell(hash: string, account: string, state: PictureState): Promise<void> {
		pictures.untell(this.sql, hash, account, state);
	}

	async dropLockedPictures(before: number): Promise<void> {
		pictures.dropLocked(this.sql, before);
	}

	async dropCheckedPictures(before: number): Promise<void> {
		pictures.dropChecked(this.sql, before);
	}

	async reportIds(): Promise<number[]> {
		return this.sql
			.exec<{ id: number }>('SELECT id FROM reports WHERE post IS NULL')
			.toArray()
			.map((row) => row.id);
	}

	/**
	 * Writes the reports' part of a nightly copy (worker/copies/), and says what is in it. What a
	 * forum post was sent with is left out, like the forum: a copy can't bring back a deleted one.
	 */
	async saveCopy(path: string): Promise<{ id: number; title: string }[]> {
		const rows = rowsOf(this.sql, 'reports').filter((row) => row.post == null);
		await writeFile(this.env.COPIES!, path, rows);
		return rows.map((row) => ({ id: Number(row.id), title: String(row.title) }));
	}

	/**
	 * Puts back these reports from a copy, where they are gone; how many. One whose sender's
	 * account is not in `accounts` comes back without who sent it: they deleted that. The same
	 * for the account it is about.
	 */
	async putBack(path: string, ids: number[], accounts: string[]): Promise<number> {
		const senderless = Object.fromEntries(SENDER_COLUMNS.map((name) => [name, null]));
		const gone = (id: unknown) => !!id && !accounts.includes(String(id));
		const rows = ((await readFile<AnyRow[]>(this.env.COPIES!, path)) ?? []).map((row): AnyRow => {
			const about = row.about ? (JSON.parse(String(row.about)) as StoredAbout) : undefined;
			return {
				...row,
				...(gone(row.user_id) ? senderless : {}),
				...(about && gone(about.account) ? { about: JSON.stringify(withoutAccount(about)) } : {})
			};
		});
		return addRows(
			this.sql,
			'reports',
			rows.filter((row) => ids.includes(Number(row.id)))
		);
	}

	/** Whether the account signing in with `email` is in ADMIN_EMAILS. */
	async isAdmin(email: string): Promise<boolean> {
		return listedAdmin(this.env.ADMIN_EMAILS, email);
	}
}

/** This Worker's own ReportBox, which the shared data Worker also uses. */
export const localReports = (env: Pick<ReportBoxEnv, 'REPORTS'>, key = ALL) =>
	env.REPORTS.get(env.REPORTS.idFromName(key));

/** The ReportBox: the shared data Worker's when bound, else this Worker's own. */
export function reportBox(env: ReportBoxEnv): DurableObjectStub<ReportBox> {
	return env.DATA ? remote(env.DATA, 'reports', ALL) : localReports(env);
}
