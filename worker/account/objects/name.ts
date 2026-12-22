import { DurableObject } from 'cloudflare:workers';
import type { AccountEnv } from '../objects.ts';

/**
 * One username: which user holds it, or, for a while after they changed it, whom it is kept for
 * (objects/old-names.ts). Unclaimed names keep no storage.
 */
export class AccountName extends DurableObject<AccountEnv> {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: AccountEnv) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.createTables();
	}

	private createTables(): void {
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS owner (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				user_id TEXT NOT NULL
			);
			CREATE TABLE IF NOT EXISTS held (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				user_id TEXT NOT NULL,
				until INTEGER NOT NULL
			);
		`);
	}

	/** Whom the name is kept for, though nobody goes by it now. */
	private keptFor(now: number): string | undefined {
		return this.sql
			.exec<{ user_id: string }>('SELECT user_id FROM held WHERE id = 1 AND until > ?', now)
			.toArray()[0]?.user_id;
	}

	/** Gives the name to `userId` unless someone else holds it, or lately did. */
	async claim(userId: string): Promise<boolean> {
		const owner = (await this.holder()) ?? this.keptFor(Date.now());
		if (owner && owner !== userId) return false;
		this.sql.exec('DELETE FROM held');
		await this.ctx.storage.deleteAlarm();
		this.sql.exec('INSERT OR REPLACE INTO owner (id, user_id) VALUES (1, ?)', userId);
		return true;
	}

	/** Whether an account could take the name now, for someone making one (`/api/auth/start`). */
	async isFree(): Promise<boolean> {
		return ((await this.holder()) ?? this.keptFor(Date.now())) === undefined;
	}

	/** Who holds the name, if anyone (friend requests by username, worker/friends/). */
	async holder(): Promise<string | undefined> {
		return this.sql.exec<{ user_id: string }>('SELECT user_id FROM owner WHERE id = 1').toArray()[0]
			?.user_id;
	}

	/** `userId` goes by another name now: nobody is found by this one, and it is kept for them. */
	async hold(userId: string, until: number): Promise<void> {
		if ((await this.holder()) !== userId) return;
		this.sql.exec('DELETE FROM owner');
		this.sql.exec(
			'INSERT OR REPLACE INTO held (id, user_id, until) VALUES (1, ?, ?)',
			userId,
			until
		);
		await this.ctx.storage.setAlarm(until);
	}

	/** The name was kept long enough. */
	override async alarm(): Promise<void> {
		this.sql.exec('DELETE FROM held WHERE until <= ?', Date.now());
		await this.clearIfUnused();
	}

	/** Frees the name if `userId` holds it or it is kept for them. */
	async release(userId: string): Promise<void> {
		this.sql.exec('DELETE FROM owner WHERE user_id = ?', userId);
		this.sql.exec('DELETE FROM held WHERE user_id = ?', userId);
		await this.clearIfUnused();
	}

	private async clearIfUnused(): Promise<void> {
		const { n } = this.sql
			.exec<{ n: number }>('SELECT (SELECT COUNT(*) FROM owner) + (SELECT COUNT(*) FROM held) AS n')
			.one();
		if (n === 0) {
			await this.ctx.storage.deleteAll();
			// The table comes back, so later calls on this instance (a lookup of the freed name) work.
			this.createTables();
		}
	}
}
