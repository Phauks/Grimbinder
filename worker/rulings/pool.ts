import { DurableObject } from 'cloudflare:workers';
import {
	PUBLIC_QUIET_MS,
	PUBLIC_RECEIVED_PER_DAY
} from '../../src/lib/core/protocol/rulings/rulings-protocol.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Everyone who takes questions about rulings from the general public (rulings-protocol.ts, Trevor
 * 2026-12-25), one object for all of them. Only the server reads it: no list of these people is
 * ever sent to anyone.
 */
export class RulingPool extends DurableObject {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS member (id TEXT PRIMARY KEY, seen INTEGER NOT NULL);
			-- The games each one says they know, as on their own desk (desk.ts).
			CREATE TABLE IF NOT EXISTS known (
				id TEXT NOT NULL,
				game TEXT NOT NULL,
				PRIMARY KEY (id, game)
			);
			-- The questions of the last day, for how many each one gets.
			CREATE TABLE IF NOT EXISTS sent (id TEXT NOT NULL, at INTEGER NOT NULL);
		`);
	}

	/** `id` takes these questions, and has the app open now. */
	async join(id: string, now: number): Promise<void> {
		this.forgetOld(now);
		this.sql.exec('INSERT OR REPLACE INTO member (id, seen) VALUES (?, ?)', id, now);
	}

	/** The games `id` knows, in place of the ones before; nothing for someone not on the list. */
	async knows(id: string, games: string[]): Promise<void> {
		this.sql.exec('DELETE FROM known WHERE id = ?', id);
		for (const game of games) {
			this.sql.exec('INSERT INTO known (id, game) SELECT id, ? FROM member WHERE id = ?', game, id);
		}
	}

	/** Nothing about `id` stays: not on the list, nor the games it knows, nor what it got today. */
	async leave(id: string): Promise<void> {
		this.sql.exec('DELETE FROM member WHERE id = ?', id);
		this.sql.exec('DELETE FROM known WHERE id = ?', id);
		this.sql.exec('DELETE FROM sent WHERE id = ?', id);
	}

	private forgetOld(now: number): void {
		this.sql.exec('DELETE FROM sent WHERE at < ?', now - DAY_MS);
	}

	/** Those who could get a question about `game` now, in an order of chance, but for `me`. */
	async ready(me: string, game: string, now: number): Promise<string[]> {
		this.forgetOld(now);
		return this.sql
			.exec<{ id: string }>(
				`SELECT id FROM member WHERE id != ? AND seen > ?
				AND EXISTS (SELECT 1 FROM known WHERE known.id = member.id AND known.game = ?)
				AND (SELECT COUNT(*) FROM sent WHERE sent.id = member.id) < ?
				ORDER BY random() LIMIT 200`,
				me,
				now - PUBLIC_QUIET_MS,
				game,
				PUBLIC_RECEIVED_PER_DAY
			)
			.toArray()
			.map(({ id }) => id);
	}

	async sentTo(ids: string[], now: number): Promise<void> {
		for (const id of ids) this.sql.exec('INSERT INTO sent (id, at) VALUES (?, ?)', id, now);
	}
}
