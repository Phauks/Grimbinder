import { DurableObject } from 'cloudflare:workers';
import {
	RULING_TTL_MS,
	type RulingQuestion,
	type RulingState
} from '../../src/lib/core/protocol/rulings/rulings-protocol.ts';

/** An answer as kept, by its writer's account id. */
export interface KeptAnswer {
	line: number;
	by: string;
	pick: string;
	why: string;
	at: number;
}

/** A question as kept: everything but its board, which is read on its own. */
export interface KeptQuestion extends RulingQuestion {
	/** The account that asked. */
	by: string;
	at: number;
	/** The live room it was asked from; empty for none. Never sent to anyone. */
	room: string;
	state: RulingState;
	ruling: string;
	board: boolean;
	asked: string[];
	/** Those of `asked` chosen from the general public. Who they are is never sent to the asker. */
	strangers: string[];
	answers: KeptAnswer[];
}

/**
 * One question about a live game (rulings-protocol.ts), named by its id: who asked, who it went
 * to, their answers, and the board if one was sent. Who may call what is checked first, in
 * rulings.ts. All of it goes a week after it was asked.
 */
export class RulingQuestionBox extends DurableObject {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.createTables();
	}

	private createTables(): void {
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS question (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				asker TEXT NOT NULL,
				at INTEGER NOT NULL,
				room TEXT NOT NULL,
				-- RulingQuestion as JSON.
				words TEXT NOT NULL,
				board TEXT,
				state TEXT NOT NULL,
				ruling TEXT NOT NULL
			);
			CREATE TABLE IF NOT EXISTS asked (id TEXT PRIMARY KEY);
			CREATE TABLE IF NOT EXISTS stranger (id TEXT PRIMARY KEY);
			CREATE TABLE IF NOT EXISTS answer (
				line INTEGER PRIMARY KEY AUTOINCREMENT,
				writer TEXT NOT NULL UNIQUE,
				pick TEXT NOT NULL,
				why TEXT NOT NULL,
				at INTEGER NOT NULL
			);
		`);
	}

	async ask(
		by: string,
		words: RulingQuestion,
		{ to, strangers }: { to: string[]; strangers: string[] },
		{ room, board, now }: { room: string; board: string | null; now: number }
	): Promise<void> {
		this.sql.exec(
			`INSERT INTO question (id, asker, at, room, words, board, state, ruling)
			VALUES (1, ?, ?, ?, ?, ?, 'open', '')`,
			by,
			now,
			room,
			JSON.stringify(words),
			board
		);
		await this.askMore({ to, strangers });
		await this.ctx.storage.setAlarm(now + RULING_TTL_MS);
	}

	async askMore({ to, strangers }: { to: string[]; strangers: string[] }): Promise<void> {
		for (const id of [...to, ...strangers]) {
			this.sql.exec('INSERT OR IGNORE INTO asked (id) VALUES (?)', id);
		}
		for (const id of strangers) this.sql.exec('INSERT OR IGNORE INTO stranger (id) VALUES (?)', id);
	}

	async read(): Promise<KeptQuestion | undefined> {
		const row = this.sql
			.exec<{
				asker: string;
				at: number;
				room: string;
				words: string;
				board: number;
				state: RulingState;
				ruling: string;
			}>('SELECT asker, at, room, words, board IS NOT NULL AS board, state, ruling FROM question')
			.toArray()[0];
		if (!row) return undefined;
		return {
			...(JSON.parse(row.words) as RulingQuestion),
			by: row.asker,
			at: row.at,
			room: row.room,
			state: row.state,
			ruling: row.ruling,
			board: row.board === 1,
			asked: this.sql
				.exec<{ id: string }>('SELECT id FROM asked ORDER BY rowid')
				.toArray()
				.map(({ id }) => id),
			strangers: this.sql
				.exec<{ id: string }>('SELECT id FROM stranger')
				.toArray()
				.map(({ id }) => id),
			answers: this.sql
				.exec<{ line: number; by: string; pick: string; why: string; at: number }>(
					'SELECT line, writer AS by, pick, why, at FROM answer ORDER BY line'
				)
				.toArray()
				.map(({ line, by, pick, why, at }) => ({ line, by, pick, why, at }))
		};
	}

	async board(): Promise<string | undefined> {
		const row = this.sql.exec<{ board: string | null }>('SELECT board FROM question').toArray()[0];
		return row?.board ?? undefined;
	}

	/** It goes to the general public too, so what they may not see is gone from now on. */
	async openUp(game: string, board: string | null): Promise<void> {
		const { words } = this.sql.exec<{ words: string }>('SELECT words FROM question').one();
		this.sql.exec(
			'UPDATE question SET words = ?, board = ?',
			JSON.stringify({ ...(JSON.parse(words) as RulingQuestion), game }),
			board
		);
	}

	/** `by`'s answer, in place of their earlier one. */
	async answer(by: string, pick: string, why: string, now: number): Promise<void> {
		this.sql.exec(
			`INSERT INTO answer (writer, pick, why, at) VALUES (?, ?, ?, ?)
			ON CONFLICT (writer) DO UPDATE SET
				pick = excluded.pick, why = excluded.why, at = excluded.at`,
			by,
			pick,
			why,
			now
		);
	}

	/** The question is over: `ruling` says how, or is empty. */
	async close(ruling: string): Promise<void> {
		this.sql.exec('UPDATE question SET state = ?, ruling = ?', ruling ? 'ruled' : 'closed', ruling);
	}

	async deleteAnswer(line: number): Promise<boolean> {
		return this.sql.exec('DELETE FROM answer WHERE line = ?', line).rowsWritten > 0;
	}

	/** `id` is out of it: they were in the game, blocked its asker, or their account is gone. */
	async drop(id: string): Promise<void> {
		this.sql.exec('DELETE FROM asked WHERE id = ?', id);
		// Counted still, by no one's id: a question goes to only so many of the general public.
		this.sql.exec('UPDATE stranger SET id = ? WHERE id = ?', `gone-${crypto.randomUUID()}`, id);
		this.sql.exec('DELETE FROM answer WHERE writer = ?', id);
	}

	async erase(): Promise<void> {
		await this.ctx.storage.deleteAlarm();
		await this.ctx.storage.deleteAll();
		this.createTables();
	}

	override async alarm(): Promise<void> {
		await this.erase();
	}
}
