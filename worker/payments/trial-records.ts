/**
 * Who had a free trial of Pro (src/lib/core/payments/trials.ts), in the one ReportBox. A record
 * says only that some email address or card had one, scrambled with a secret that isn't kept with
 * it, and names no account, so it can outlive one. The trials running now do name theirs, for the
 * emails about them, and are forgotten when they end.
 */
import type { KeptSubscription } from '../../src/lib/core/payments/subscriptions.ts';

export const TRIAL_RECORD_TABLES = `
	CREATE TABLE IF NOT EXISTS trial_record (
		-- An email address or a card, scrambled (trials.ts \`scrambled\`).
		key TEXT PRIMARY KEY,
		kind TEXT NOT NULL,
		started_at INTEGER NOT NULL,
		delete_at INTEGER NOT NULL
	);
	CREATE TABLE IF NOT EXISTS trial_running (
		account TEXT PRIMARY KEY,
		provider TEXT NOT NULL,
		id TEXT NOT NULL,
		welcomed INTEGER NOT NULL DEFAULT 0,
		reminded INTEGER NOT NULL DEFAULT 0
	);
`;

export interface NewTrial extends Pick<KeptSubscription, 'provider' | 'id'> {
	account: string;
	mail: string;
	/** Missing when the provider doesn't say which card it is. */
	card: string | undefined;
	now: number;
	deleteAt: number;
}

export interface RunningTrial extends Pick<KeptSubscription, 'provider' | 'id'> {
	account: string;
	reminded: boolean;
}

/** The two emails about a trial, each sent once. */
export type TrialEmail = 'welcomed' | 'reminded';

/** `known` for one that is running already: a provider says so more than once. */
export function startTrial(sql: SqlStorage, trial: NewTrial): 'started' | 'known' | 'used' {
	const { account, provider, id, mail, card, now, deleteAt } = trial;
	const running = sql
		.exec<{ id: string }>('SELECT id FROM trial_running WHERE account = ?', account)
		.toArray()[0];
	if (running?.id === id) return 'known';
	const keys = [
		['email', mail],
		['card', card]
	].filter((each): each is [string, string] => each[1] !== undefined);
	if (keys.some(([, key]) => hadTrial(sql, key))) return 'used';
	for (const [kind, key] of keys) {
		sql.exec(
			'INSERT INTO trial_record (key, kind, started_at, delete_at) VALUES (?, ?, ?, ?)',
			key,
			kind,
			now,
			deleteAt
		);
	}
	sql.exec(
		'INSERT OR REPLACE INTO trial_running (account, provider, id) VALUES (?, ?, ?)',
		account,
		provider,
		id
	);
	return 'started';
}

export const hadTrial = (sql: SqlStorage, key: string): boolean =>
	sql.exec('SELECT 1 FROM trial_record WHERE key = ?', key).toArray().length > 0;

export const trialsSince = (sql: SqlStorage, since: number): number =>
	sql
		.exec<{ n: number }>(
			"SELECT COUNT(*) AS n FROM trial_record WHERE kind = 'email' AND started_at >= ?",
			since
		)
		.one().n;

/** Marks an email as sent, or not sent after all. False when it was marked already. */
export function markTrialEmail(
	sql: SqlStorage,
	account: string,
	email: TrialEmail,
	sent: boolean
): boolean {
	const column = email === 'welcomed' ? 'welcomed' : 'reminded';
	return (
		sql.exec(
			`UPDATE trial_running SET ${column} = ? WHERE account = ? AND ${column} <> ?`,
			sent ? 1 : 0,
			account,
			sent ? 1 : 0
		).rowsWritten > 0
	);
}

export const runningTrials = (sql: SqlStorage): RunningTrial[] =>
	sql
		.exec<{ account: string; provider: string; id: string; reminded: number }>(
			'SELECT account, provider, id, reminded FROM trial_running'
		)
		.toArray()
		.map(({ reminded, ...trial }) => ({ ...trial, reminded: reminded === 1 }));

export function endTrial(sql: SqlStorage, account: string): void {
	sql.exec('DELETE FROM trial_running WHERE account = ?', account);
}

export function dropTrialRecords(sql: SqlStorage, now: number): void {
	sql.exec('DELETE FROM trial_record WHERE delete_at <= ?', now);
}
