/**
 * Where reports and admins are kept. With `DATA` bound, in the shared data Worker
 * (worker/shared-data.ts), so production and every preview see the same reports and admins
 * (Trevor, 2026-10-19: "I would prefer it all uses the same"). Without it, this Worker's own
 * object, as before; REPORTS stays bound either way, so its data is never deleted.
 */
import { DurableObject } from 'cloudflare:workers';
import {
	isClosedStatus,
	reportedThing,
	REPORT_OPTIONAL_FIELDS,
	type MessageRef,
	type Report,
	type ReportDraft,
	type ReportStatus
} from '../src/lib/features/reports/reports-protocol.ts';
import { normaliseEmail } from '../src/lib/features/account/account-protocol.ts';
import { readFile, writeFile } from './copies/files.ts';
import { addRows, rowsOf, type Row as AnyRow } from './copies/rows.ts';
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
}

/** The message between accounts a report is about, with its words when the report came. */
export interface ReportedMessage extends MessageRef {
	text: string;
	deleted?: true;
	/** Whose it was, for a question about a ruling or an answer to one. */
	by?: string;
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
	}

	async add(
		draft: ReportDraft,
		now: number,
		userId?: string,
		message?: ReportedMessage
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
			const left = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM reports').one().n;
			if (left >= MAX_STORED) return undefined;
		}
		return this.sql
			.exec<{ id: number }>(
				`INSERT INTO reports (kind, title, body, details, contact, page, build, device, created_at,
				 user_id, script, script_name, send_id, game, message)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
				draft.kind,
				draft.title,
				draft.body,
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
				message ? JSON.stringify(message) : null
			)
			.one().id;
	}

	/**
	 * Newest first, each with its sending account's id. `fromAccounts`: only those sent while
	 * signed in (what a non-admin may read). Scripts are left out (`script`). `withScripts`:
	 * include whether each has one and its name; an app from before scripts doesn't ask, as it
	 * wouldn't keep them from other readers (the data Worker deploys from beta before main).
	 * `withGames`: include whether each has a game (`game`), asked for the same way.
	 * `withMessages`: include the words of the message each is about, for the admins only.
	 */
	async list(
		fromAccounts = false,
		withScripts = false,
		withGames = false,
		withMessages = false
	): Promise<(Report & { userId?: string })[]> {
		return this.#rows(
			fromAccounts ? 'WHERE user_id IS NOT NULL' : '',
			[],
			withScripts,
			withGames,
			withMessages
		);
	}

	/** Every report the account sent, for "Download my data". */
	async sentBy(userId: string): Promise<(Report & { userId?: string })[]> {
		return this.#rows('WHERE user_id = ?', [userId], true, true);
	}

	/**
	 * The account was deleted: what it sent goes. An open report about a Workshop item or harmful
	 * content stays, so what it is about can't outlast it, without anything saying who sent it.
	 */
	async forget(userId: string): Promise<void> {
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
	}

	#rows(
		where: string,
		values: SqlStorageValue[],
		withScripts: boolean,
		withGames: boolean,
		withMessages = false
	): (Report & { userId?: string })[] {
		return this.sql
			.exec<Row>(
				`SELECT id, kind, title, body, details, contact, page, build, device, status, created_at,
				 user_id, script_name, script IS NOT NULL AS has_script, game IS NOT NULL AS has_game, message
				 FROM reports ${where} ORDER BY id DESC`,
				...values
			)
			.toArray()
			.map((row) => {
				const report: Report & { userId?: string } = {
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
				if (withScripts && row.has_script) report.hasScript = true;
				if (withGames && row.has_game) report.hasGame = true;
				if (withMessages && row.message) {
					const { text, deleted, by, ...ref } = JSON.parse(row.message) as ReportedMessage;
					const about = reportedThing(ref);
					report.message = {
						text,
						...(deleted ? { deleted } : {}),
						...(about ? { about } : {}),
						...(by !== undefined ? { by } : {})
					};
				}
				if (row.user_id !== null) report.userId = row.user_id;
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
	}

	async remove(id: number): Promise<boolean> {
		return this.sql.exec('DELETE FROM reports WHERE id = ?', id).rowsWritten > 0;
	}

	async reportIds(): Promise<number[]> {
		return this.sql
			.exec<{ id: number }>('SELECT id FROM reports')
			.toArray()
			.map((row) => row.id);
	}

	/** Writes the reports' part of a nightly copy (worker/copies/), and says what is in it. */
	async saveCopy(path: string): Promise<{ id: number; title: string }[]> {
		const rows = rowsOf(this.sql, 'reports');
		await writeFile(this.env.COPIES!, path, rows);
		return rows.map((row) => ({ id: Number(row.id), title: String(row.title) }));
	}

	/**
	 * Puts back these reports from a copy, where they are gone; how many. One whose sender's
	 * account is not in `accounts` comes back without who sent it: they deleted that.
	 */
	async putBack(path: string, ids: number[], accounts: string[]): Promise<number> {
		const senderless = Object.fromEntries(SENDER_COLUMNS.map((name) => [name, null]));
		const rows = ((await readFile<AnyRow[]>(this.env.COPIES!, path)) ?? []).map((row) =>
			row.user_id && !accounts.includes(String(row.user_id)) ? { ...row, ...senderless } : row
		);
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
