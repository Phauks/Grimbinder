import {
	MAX_WRONG_CODES_PER_DAY,
	normaliseCode,
	STEP_FRESH_MS
} from '../../../src/lib/core/protocol/account/account-protocol.ts';
import { sha256 } from '../crypto.ts';
import { base32, newTotpKey, totpMatch } from '../totp.ts';
import { HOUR_MS } from './shared.ts';

/**
 * An account's second step at sign-in (Trevor, 2026-12-22: "a second step for admins"): a code from
 * an authenticator app, or one of the backup codes shown once when it was set up. An
 * authenticator app and not a passkey, because a passkey belongs to one domain and the app's
 * may change.
 */
export const SECOND_STEP_TABLES = `
	-- The authenticator app's key, and the last code's time step, so no code works twice.
	CREATE TABLE IF NOT EXISTS second_step (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		key TEXT NOT NULL,
		last_step INTEGER NOT NULL
	);
	-- A key shown to be set up, until a code from it proves the app has it.
	CREATE TABLE IF NOT EXISTS second_step_new (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		key TEXT NOT NULL,
		made_at INTEGER NOT NULL
	);
	CREATE TABLE IF NOT EXISTS second_step_backup (hash TEXT PRIMARY KEY);
	CREATE TABLE IF NOT EXISTS second_step_wrong (at INTEGER NOT NULL);
	-- The sessions that passed it.
	CREATE TABLE IF NOT EXISTS session_second_step (id TEXT PRIMARY KEY);
	-- When each last typed a code, for what asks for a new one (stepIsFresh).
	CREATE TABLE IF NOT EXISTS session_second_step_at (id TEXT PRIMARY KEY, at INTEGER NOT NULL);
`;

const BACKUP_CODES = 10;
const SET_UP_MS = HOUR_MS;

/** `none` is an account that has not set it up; `asked` a session that has yet to pass it. */
export type SecondStepState = 'none' | 'asked' | 'passed';
export type SecondStepResult = { ok: true } | { ok: false; reason: 'wrong' | 'day' };

const has = (sql: SqlStorage, query: string, ...values: SqlStorageValue[]) =>
	sql.exec(query, ...values).toArray().length > 0;

/** Backup codes read alike however they are typed. */
const plainBackup = (code: string) => code.toUpperCase().replace(/[^A-Z2-7]/g, '');
const backupHash = (code: string) => sha256(`backup:${plainBackup(code)}`);

export const hasSecondStep = (sql: SqlStorage): boolean => has(sql, 'SELECT 1 FROM second_step');

export function secondStepOf(sql: SqlStorage, sessionId: string): SecondStepState {
	if (!hasSecondStep(sql)) return 'none';
	return has(sql, 'SELECT 1 FROM session_second_step WHERE id = ?', sessionId) ? 'passed' : 'asked';
}

/** Whether the session typed a code in the last STEP_FRESH_MS. */
export function stepIsFresh(sql: SqlStorage, sessionId: string, now: number): boolean {
	return has(
		sql,
		'SELECT 1 FROM session_second_step_at WHERE id = ? AND at > ?',
		sessionId,
		now - STEP_FRESH_MS
	);
}

function passed(sql: SqlStorage, sessionId: string, now: number, keep = true): void {
	sql.exec('INSERT OR IGNORE INTO session_second_step (id) VALUES (?)', sessionId);
	if (!keep) return;
	sql.exec('INSERT OR REPLACE INTO session_second_step_at (id, at) VALUES (?, ?)', sessionId, now);
}

/** Forgets the sessions that ended. */
export function dropEndedSteps(sql: SqlStorage): void {
	for (const table of ['session_second_step', 'session_second_step_at'])
		sql.exec(`DELETE FROM ${table} WHERE id NOT IN (SELECT id FROM sessions)`);
}

/** As if it was never set up: an owner helps an admin who lost their app and backup codes. */
export function clearSecondStep(sql: SqlStorage): void {
	for (const table of [
		'second_step',
		'second_step_new',
		'second_step_backup',
		'second_step_wrong',
		'session_second_step',
		'session_second_step_at'
	])
		sql.exec(`DELETE FROM ${table}`);
}

/** A new key to show; the one in use stays until a code from this one is typed. */
export function startSecondStep(sql: SqlStorage, now: number): string {
	const key = newTotpKey();
	sql.exec('INSERT OR REPLACE INTO second_step_new (id, key, made_at) VALUES (1, ?, ?)', key, now);
	return key;
}

/**
 * Takes the new key into use once its app shows the right code; every other session has to pass
 * it then. Returns the backup codes, kept only as hashes, or undefined for a wrong code.
 */
export async function finishSecondStep(
	sql: SqlStorage,
	code: string,
	sessionId: string,
	now: number
): Promise<string[] | undefined> {
	const [row] = sql
		.exec<{
			key: string;
		}>('SELECT key FROM second_step_new WHERE made_at > ?', now - SET_UP_MS)
		.toArray();
	const step = row && (await totpMatch(row.key, code, now));
	if (step === undefined) return undefined;
	const codes = Array.from({ length: BACKUP_CODES }, () =>
		// 80 random bits, so guessing one is hopeless and a plain hash is enough.
		base32(crypto.getRandomValues(new Uint8Array(10)))
	);
	const hashes = await Promise.all(codes.map(backupHash));
	sql.exec(
		'INSERT OR REPLACE INTO second_step (id, key, last_step) VALUES (1, ?, ?)',
		row.key,
		step
	);
	sql.exec('DELETE FROM second_step_new');
	sql.exec('DELETE FROM second_step_wrong');
	sql.exec('DELETE FROM second_step_backup');
	for (const hash of hashes) sql.exec('INSERT INTO second_step_backup (hash) VALUES (?)', hash);
	sql.exec('DELETE FROM session_second_step');
	sql.exec('DELETE FROM session_second_step_at');
	passed(sql, sessionId, now);
	return codes.map((text) => text.match(/.{4}/g)!.join('-'));
}

/**
 * Passes the step on this session. After MAX_WRONG_CODES_PER_DAY wrong codes only a backup code
 * works until the day is over: no number of guesses reaches one of those. Without `keep` the code
 * was for one act, and the next that asks (stepIsFresh) wants another.
 */
export async function enterSecondStep(
	sql: SqlStorage,
	typed: string,
	sessionId: string,
	now: number,
	keep = true
): Promise<SecondStepResult> {
	const pass = (): SecondStepResult => {
		passed(sql, sessionId, now, keep);
		return { ok: true };
	};
	const code = normaliseCode(typed);
	if (!code) {
		const used = sql.exec(
			'DELETE FROM second_step_backup WHERE hash = ?',
			await backupHash(typed)
		).rowsWritten;
		return used ? pass() : { ok: false, reason: 'wrong' };
	}
	sql.exec('DELETE FROM second_step_wrong WHERE at <= ?', now - 24 * HOUR_MS);
	const { n } = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM second_step_wrong').one();
	if (n >= MAX_WRONG_CODES_PER_DAY) return { ok: false, reason: 'day' };
	// Counted before it is checked, so tries sent at once can't pass the limit together.
	const id = sql
		.exec<{ rowid: number }>('INSERT INTO second_step_wrong (at) VALUES (?) RETURNING rowid', now)
		.one().rowid;
	const [row] = sql.exec<{ key: string }>('SELECT key FROM second_step').toArray();
	const step = row && (await totpMatch(row.key, code, now));
	if (
		step === undefined ||
		!sql.exec('UPDATE second_step SET last_step = ? WHERE last_step < ?', step, step).rowsWritten
	) {
		return { ok: false, reason: 'wrong' };
	}
	sql.exec('DELETE FROM second_step_wrong WHERE rowid = ?', id);
	return pass();
}
