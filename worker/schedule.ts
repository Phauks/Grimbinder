/**
 * Scheduled games (plan M117, src/lib/core/schedule/schedule.ts), kept in the shared data
 * Worker so a game posted on one build is seen on every one, as accounts and groups are.
 *
 * `ScheduledGame` is one game, by its id: what its poster wrote, its host, the people going and
 * the room once it opens. A game that repeats moves to its next date when one is over, with no
 * one going yet; one that doesn't is deleted. `ScheduleList` is one list of game ids: the
 * public one, a group's (`group:<code>`) or an account's own (`account:<id>`, games it posted,
 * hosts or goes to). A list keeps ids only; the routes (schedule-routes.ts) read each game and
 * drop ids whose game is gone.
 */
import { DurableObject } from 'cloudflare:workers';
import {
	currentStart,
	SCHEDULE_OVER_AFTER_MS,
	type ScheduleDraft
} from '../src/lib/core/schedule/schedule.ts';

/** A game as stored: the draft with `host` taken out, since the host is an account. */
export interface StoredGame {
	draft: Omit<ScheduleDraft, 'host'>;
	poster: string;
	host: string | null;
	room: string | null;
	created: number;
}

/** One person going: when they said so, and when their page last said they were here. */
export interface GoingRow {
	id: string;
	at: number;
	seen: number | null;
}

export interface GameRecord extends StoredGame {
	people: GoingRow[];
}

export class ScheduledGame extends DurableObject {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.#tables();
	}

	#tables(): void {
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS game (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				json TEXT NOT NULL
			);
			CREATE TABLE IF NOT EXISTS going (
				id TEXT PRIMARY KEY,
				at INTEGER NOT NULL,
				seen INTEGER
			);
		`);
	}

	/** Deletes the game; its tables are made again empty, so it reads as none. */
	async #erase(): Promise<void> {
		await this.ctx.storage.deleteAlarm();
		await this.ctx.storage.deleteAll();
		this.#tables();
	}

	#read(): StoredGame | undefined {
		const row = this.sql.exec<{ json: string }>('SELECT json FROM game').toArray()[0];
		return row ? (JSON.parse(row.json) as StoredGame) : undefined;
	}

	#write(game: StoredGame): void {
		this.sql.exec('INSERT OR REPLACE INTO game (id, json) VALUES (1, ?)', JSON.stringify(game));
		void this.ctx.storage.setAlarm(game.draft.at + SCHEDULE_OVER_AFTER_MS);
	}

	#people(): GoingRow[] {
		return this.sql
			.exec<{ id: string; at: number; seen: number | null }>(
				'SELECT id, at, seen FROM going ORDER BY at, id'
			)
			.toArray()
			.map(({ id, at, seen }) => ({ id, at, seen }));
	}

	/**
	 * The game as it is at `now`: moved to its next date when one is over, with only its host
	 * still going and no room; undefined, and deleted, when it is over for good.
	 */
	async #current(now: number): Promise<StoredGame | undefined> {
		const game = this.#read();
		if (!game) return undefined;
		const at = currentStart(game.draft.at, game.draft.repeats, now);
		if (at === undefined) {
			await this.#erase();
			return undefined;
		}
		if (at !== game.draft.at) {
			game.draft.at = at;
			game.room = null;
			this.sql.exec('DELETE FROM going WHERE id IS NOT ?', game.host);
			this.sql.exec('UPDATE going SET seen = NULL');
			this.#write(game);
		}
		return game;
	}

	/** Starts the game; false when the id is taken. */
	async create(game: StoredGame, now: number): Promise<boolean> {
		if (this.#read()) return false;
		this.#write(game);
		if (game.host) this.sql.exec('INSERT INTO going (id, at) VALUES (?, ?)', game.host, now);
		return true;
	}

	async get(now: number): Promise<GameRecord | undefined> {
		const game = await this.#current(now);
		return game && { ...game, people: this.#people() };
	}

	/** The poster changes what they wrote, and may take or give up hosting it. */
	async edit(
		poster: string,
		draft: Omit<ScheduleDraft, 'host'>,
		host: 'me' | 'needed',
		now: number
	): Promise<boolean> {
		const game = await this.#current(now);
		if (!game || game.poster !== poster) return false;
		const moved = draft.at !== game.draft.at;
		game.draft = draft;
		if (moved) game.room = null;
		if (host === 'me' && game.host === null) {
			game.host = poster;
			this.sql.exec('INSERT OR IGNORE INTO going (id, at) VALUES (?, ?)', poster, now);
		} else if (host === 'needed' && game.host === poster) {
			game.host = null;
		}
		this.#write(game);
		return true;
	}

	/** No longer shown in the group `code`: its poster left it, or it was deleted. */
	async hideFrom(code: string): Promise<void> {
		const game = this.#read();
		if (!game?.draft.visibility.includes(code)) return;
		game.draft.visibility = game.draft.visibility.filter((v) => v !== code);
		this.#write(game);
	}

	/** The poster cancels it: everyone who had it on a list, so each can forget it. */
	async cancel(poster: string): Promise<{ people: string[]; visibility: string[] } | undefined> {
		const game = this.#read();
		if (!game || game.poster !== poster) return undefined;
		const people = this.#people().map((p) => p.id);
		await this.#erase();
		return { people, visibility: game.draft.visibility };
	}

	/** Says someone is going, or not; 'full' when every seat is taken. The host stays going. */
	async going(id: string, on: boolean, now: number): Promise<'ok' | 'full' | 'not-found' | 'host'> {
		const game = await this.#current(now);
		if (!game) return 'not-found';
		if (!on) {
			if (game.host === id) return 'host';
			this.sql.exec('DELETE FROM going WHERE id = ?', id);
			return 'ok';
		}
		const people = this.#people();
		if (people.some((p) => p.id === id)) return 'ok';
		if (people.length >= game.draft.seats) return 'full';
		this.sql.exec('INSERT INTO going (id, at, seen) VALUES (?, ?, ?)', id, now, now);
		return 'ok';
	}

	/** Takes the host's place while it is needed, or gives it up; 'taken' when someone has it. */
	async host(id: string, take: boolean, now: number): Promise<'ok' | 'taken' | 'not-found'> {
		const game = await this.#current(now);
		if (!game) return 'not-found';
		if (!take) {
			if (game.host === id) {
				game.host = null;
				game.room = null;
				this.#write(game);
			}
			return 'ok';
		}
		if (game.host === id) return 'ok';
		if (game.host !== null) return 'taken';
		game.host = id;
		this.#write(game);
		this.sql.exec('INSERT OR IGNORE INTO going (id, at, seen) VALUES (?, ?, ?)', id, now, now);
		return 'ok';
	}

	/** The host opens the game in `room`: the people going, to tell. Undefined for anyone else. */
	async open(id: string, room: string, now: number): Promise<string[] | undefined> {
		const game = await this.#current(now);
		if (!game || game.host !== id) return undefined;
		const first = game.room !== room;
		game.room = room;
		this.#write(game);
		return first
			? this.#people()
					.map((p) => p.id)
					.filter((p) => p !== id)
			: [];
	}

	/** Someone going has the page open. */
	async here(id: string, now: number): Promise<void> {
		this.sql.exec('UPDATE going SET seen = ? WHERE id = ?', now, id);
	}

	/** An account is deleted: it is no longer going, and a game it posted goes. */
	async forget(id: string): Promise<{ deleted: boolean; visibility: string[]; people: string[] }> {
		const game = this.#read();
		if (!game) return { deleted: true, visibility: [], people: [] };
		if (game.poster === id) {
			const people = this.#people().map((p) => p.id);
			await this.#erase();
			return { deleted: true, visibility: game.draft.visibility, people };
		}
		this.sql.exec('DELETE FROM going WHERE id = ?', id);
		if (game.host === id) {
			game.host = null;
			game.room = null;
			this.#write(game);
		}
		return { deleted: false, visibility: [], people: [] };
	}

	/** Over: a game that repeats moves on; one that doesn't is deleted. */
	async alarm(): Promise<void> {
		await this.#current(Date.now());
	}
}

/** One list of scheduled games' ids, with when each was added. */
export class ScheduleList extends DurableObject {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.sql.exec('CREATE TABLE IF NOT EXISTS entry (id TEXT PRIMARY KEY, at INTEGER NOT NULL)');
	}

	async add(id: string, now: number): Promise<void> {
		this.sql.exec('INSERT OR IGNORE INTO entry (id, at) VALUES (?, ?)', id, now);
	}

	async remove(id: string): Promise<void> {
		this.sql.exec('DELETE FROM entry WHERE id = ?', id);
	}

	async ids(): Promise<string[]> {
		return this.sql
			.exec<{ id: string }>('SELECT id FROM entry ORDER BY at')
			.toArray()
			.map((row) => row.id);
	}
}
