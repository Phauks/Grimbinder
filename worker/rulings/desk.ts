import { DurableObject } from 'cloudflare:workers';
import {
	QUESTIONS_PER_DAY,
	RULING_TTL_MS
} from '../../src/lib/core/protocol/rulings/rulings-protocol.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Questions from others kept on one list; the oldest makes room. */
const MAX_RECEIVED = 50;

/**
 * One account's side of rulings (rulings-protocol.ts), by its id: whether its friends may ask it,
 * and which questions it asked or was asked. A yes to a group's questions is kept with the group's
 * chat (worker/messages/chat.ts), where leaving the chat ends it.
 */
export class RulingDesk extends DurableObject {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.createTables();
	}

	private createTables(): void {
		this.sql.exec(`
			-- A row while friends may ask: nobody is asked until they say so.
			CREATE TABLE IF NOT EXISTS agreed (id INTEGER PRIMARY KEY CHECK (id = 1));
			CREATE TABLE IF NOT EXISTS question (
				id TEXT PRIMARY KEY,
				mine INTEGER NOT NULL,
				at INTEGER NOT NULL
			);
			-- When this account asked each question, for the day's limit.
			CREATE TABLE IF NOT EXISTS spent (at INTEGER NOT NULL);
		`);
	}

	async agrees(): Promise<boolean> {
		return this.sql.exec('SELECT 1 FROM agreed').toArray().length > 0;
	}

	async agree(on: boolean): Promise<void> {
		this.sql.exec(on ? 'INSERT OR IGNORE INTO agreed (id) VALUES (1)' : 'DELETE FROM agreed');
	}

	/** Counts a question against the day's limit; false when it is used up. */
	async spend(now: number): Promise<boolean> {
		this.sql.exec('DELETE FROM spent WHERE at < ?', now - DAY_MS);
		const { n } = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM spent').one();
		if (n >= QUESTIONS_PER_DAY) return false;
		this.sql.exec('INSERT INTO spent (at) VALUES (?)', now);
		return true;
	}

	async note(id: string, mine: boolean, now: number): Promise<void> {
		this.sql.exec(
			'INSERT OR IGNORE INTO question (id, mine, at) VALUES (?, ?, ?)',
			id,
			mine ? 1 : 0,
			now
		);
		this.sql.exec(
			`DELETE FROM question WHERE mine = 0 AND id NOT IN
			(SELECT id FROM question WHERE mine = 0 ORDER BY at DESC LIMIT ?)`,
			MAX_RECEIVED
		);
	}

	/** The questions still kept, the newest first. */
	async questions(now: number): Promise<{ id: string; mine: boolean }[]> {
		this.sql.exec('DELETE FROM question WHERE at < ?', now - RULING_TTL_MS);
		return this.sql
			.exec<{ id: string; mine: number }>('SELECT id, mine FROM question ORDER BY at DESC, id')
			.toArray()
			.map(({ id, mine }) => ({ id, mine: mine === 1 }));
	}

	async drop(id: string): Promise<void> {
		this.sql.exec('DELETE FROM question WHERE id = ?', id);
	}

	async erase(): Promise<void> {
		await this.ctx.storage.deleteAll();
		this.createTables();
	}
}
