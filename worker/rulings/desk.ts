import { DurableObject } from 'cloudflare:workers';
import {
	QUESTIONS_PER_DAY,
	RULING_TTL_MS
} from '../../src/lib/core/protocol/rulings/rulings-protocol.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** How often the pool hears that someone still opens the app (pool.ts). */
const SEEN_EVERY_MS = DAY_MS;
/** Questions from others kept on one list; the oldest makes room. */
const MAX_RECEIVED = 50;

/**
 * One account's side of rulings (rulings-protocol.ts), by its id: whether its friends may ask it,
 * and the general public, which games it knows, and which questions it asked or was asked. A yes to a group's questions is kept with the group's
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
			-- A row while the general public may ask, and when the pool last heard of this account.
			CREATE TABLE IF NOT EXISTS open_to_public (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				seen INTEGER NOT NULL
			);
			-- The games it says it knows, which only it is ever shown. None gets it no questions.
			CREATE TABLE IF NOT EXISTS known (game TEXT PRIMARY KEY);
			CREATE TABLE IF NOT EXISTS question (
				id TEXT PRIMARY KEY,
				mine INTEGER NOT NULL,
				at INTEGER NOT NULL
			);
			-- When this account asked each question, for the day's limit.
			CREATE TABLE IF NOT EXISTS spent (at INTEGER NOT NULL);
			CREATE TABLE IF NOT EXISTS spent_public (at INTEGER NOT NULL);
		`);
	}

	async agrees(): Promise<boolean> {
		return this.sql.exec('SELECT 1 FROM agreed').toArray().length > 0;
	}

	/** Whether its friends may ask it about `game`. */
	async agreesTo(game: string | undefined): Promise<boolean> {
		return (await this.agrees()) && (await this.knows(game));
	}

	/**
	 * Whether it knows `game`. One that isn't on the Workshop is on nobody's list, so anyone who
	 * knows some game may be asked about it.
	 */
	async knows(game: string | undefined): Promise<boolean> {
		const games = await this.games();
		return game === undefined ? games.length > 0 : games.includes(game);
	}

	async games(): Promise<string[]> {
		return this.sql
			.exec<{ game: string }>('SELECT game FROM known ORDER BY rowid')
			.toArray()
			.map(({ game }) => game);
	}

	async setGames(games: string[]): Promise<void> {
		this.sql.exec('DELETE FROM known');
		for (const game of games) this.sql.exec('INSERT INTO known (game) VALUES (?)', game);
	}

	async agree(on: boolean): Promise<void> {
		this.sql.exec(on ? 'INSERT OR IGNORE INTO agreed (id) VALUES (1)' : 'DELETE FROM agreed');
	}

	/** When it last opened the app, to the day, while the general public may ask it; undefined if not. */
	async publicSeen(): Promise<number | undefined> {
		return this.sql.exec<{ seen: number }>('SELECT seen FROM open_to_public').toArray()[0]?.seen;
	}

	async agreePublic(on: boolean, now: number): Promise<void> {
		if (on) this.sql.exec('INSERT OR REPLACE INTO open_to_public (id, seen) VALUES (1, ?)', now);
		else this.sql.exec('DELETE FROM open_to_public');
	}

	/** Whether the pool is due to hear that this account is still about; counts as told. */
	async seenDue(now: number): Promise<boolean> {
		return (
			this.sql
				.exec(
					'UPDATE open_to_public SET seen = ? WHERE seen < ? RETURNING 1',
					now,
					now - SEEN_EVERY_MS
				)
				.toArray().length > 0
		);
	}

	private spentToday(table: 'spent' | 'spent_public', now: number): number {
		this.sql.exec(`DELETE FROM ${table} WHERE at < ?`, now - DAY_MS);
		return this.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`).one().n;
	}

	/** Counts a new question against the day's limit; false when it is used up. */
	async spend(now: number): Promise<boolean> {
		if (this.spentToday('spent', now) >= QUESTIONS_PER_DAY) return false;
		this.sql.exec('INSERT INTO spent (at) VALUES (?)', now);
		return true;
	}

	/** Counts asking the general public against its own limit, `most` a day. */
	async spendPublic(now: number, most: number): Promise<boolean> {
		if (this.spentToday('spent_public', now) >= most) return false;
		this.sql.exec('INSERT INTO spent_public (at) VALUES (?)', now);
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
