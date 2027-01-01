/**
 * Scheduled games (plan M117, src/lib/core/schedule/schedule.ts), kept in the shared data
 * Worker so a game posted on one build is seen on every one, as accounts and groups are.
 *
 * `ScheduledGame` is one game, by its id: what its poster wrote, its host, the people going and
 * the room once it opens, those waiting for a seat and the reminders asked for (plan M171). A
 * game that repeats moves to its next date when one is over, with no one going yet; one that
 * doesn't is deleted. A cancelled one says so to those who were going, then is deleted. `ScheduleList` is one list of game ids: the
 * public one, a group's (`group:<code>`) or an account's own (`account:<id>`, games it posted,
 * hosts or goes to). A list keeps ids only; the routes (schedule-routes.ts) read each game and
 * drop ids whose game is gone.
 */
import { DurableObject } from 'cloudflare:workers';
import {
	currentStart,
	MAX_SCHEDULE_WAITING,
	nextReminder,
	PUBLIC_VISIBILITY,
	reminderAhead,
	reminderDue,
	SCHEDULE_CANCELLED_MS,
	SCHEDULE_OVER_AFTER_MS,
	type ReminderRow,
	type ScheduleDraft,
	type ScheduleReminder
} from '../src/lib/core/schedule/schedule.ts';

/** A game as stored: the draft with `host` taken out, since the host is an account. */
export interface StoredGame {
	draft: Omit<ScheduleDraft, 'host'>;
	poster: string;
	host: string | null;
	room: string | null;
	created: number;
	/** It is or was public, so its poster picks who going sees the place. */
	picksPlace?: true;
	/** Cancelled: until when it still says so. */
	cancelled?: number;
}

/** One person going: when they said so, and when their page last said they were here. */
export interface GoingRow {
	id: string;
	at: number;
	seen: number | null;
}

export interface GameRecord extends StoredGame {
	people: GoingRow[];
	/** Waiting for a seat, first come first; missing from an older data Worker. */
	waiting?: string[];
	reminders?: ReminderRow[];
	/** The accounts its poster showed the place to; missing from an older data Worker. */
	shown?: string[];
}

/** Whether the poster picks who sees the place: from the first time the game is public, for good. */
export const picksPlace = (game: StoredGame): boolean =>
	game.picksPlace === true || game.draft.visibility.includes(PUBLIC_VISIBILITY);

/** The people to remind now, and when to look again. */
export interface DueReminders {
	name: string;
	at: number;
	people: string[];
	next: number | null;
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
			-- People waiting for a seat, by when they asked, and each person's reminder with the
			-- start it was last sent for (plan M171).
			CREATE TABLE IF NOT EXISTS waiting (id TEXT PRIMARY KEY, at INTEGER NOT NULL);
			CREATE TABLE IF NOT EXISTS reminder (
				id TEXT PRIMARY KEY,
				minutes INTEGER NOT NULL,
				sent INTEGER
			);
			-- Whom the poster showed the place to.
			CREATE TABLE IF NOT EXISTS shown (id TEXT PRIMARY KEY);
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
		void this.ctx.storage.setAlarm(game.cancelled ?? game.draft.at + SCHEDULE_OVER_AFTER_MS);
	}

	#waiting(): string[] {
		return this.sql
			.exec<{ id: string }>('SELECT id FROM waiting ORDER BY at, id')
			.toArray()
			.map(({ id }) => id);
	}

	#reminders(): ReminderRow[] {
		return this.sql
			.exec<{ id: string; minutes: number; sent: number | null }>(
				'SELECT id, minutes, sent FROM reminder'
			)
			.toArray()
			.map(({ id, minutes, sent }) => ({ id, minutes, sent }));
	}

	#shown(): string[] {
		return this.sql
			.exec<{ id: string }>('SELECT id FROM shown')
			.toArray()
			.map(({ id }) => id);
	}

	/** Neither going nor waiting any more: their reminder goes too, and sight of the place. */
	#leave(id: string): void {
		for (const table of ['going', 'waiting', 'reminder', 'shown']) {
			this.sql.exec(`DELETE FROM ${table} WHERE id = ?`, id);
		}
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
		if (game.cancelled !== undefined) {
			if (now < game.cancelled) return game;
			await this.#erase();
			return undefined;
		}
		const at = currentStart(game.draft.at, game.draft.repeats, now);
		if (at === undefined) {
			await this.#erase();
			return undefined;
		}
		if (at !== game.draft.at) {
			game.draft.at = at;
			game.room = null;
			this.sql.exec('DELETE FROM going WHERE id IS NOT ?', game.host);
			this.sql.exec('DELETE FROM waiting');
			this.sql.exec('DELETE FROM reminder WHERE id IS NOT ?', game.host);
			this.sql.exec('DELETE FROM shown WHERE id IS NOT ?', game.host);
			this.sql.exec('UPDATE going SET seen = NULL');
			this.#write(game);
		}
		return game;
	}

	/** The game while it can still be changed: not over, nor cancelled. */
	async #open(now: number): Promise<StoredGame | undefined> {
		const game = await this.#current(now);
		return game?.cancelled === undefined ? game : undefined;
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
		return (
			game && {
				...game,
				people: this.#people(),
				waiting: this.#waiting(),
				reminders: this.#reminders(),
				shown: this.#shown()
			}
		);
	}

	/** The poster changes what they wrote, and may take or give up hosting it. */
	async edit(
		poster: string,
		draft: Omit<ScheduleDraft, 'host'>,
		host: 'me' | 'needed',
		now: number
	): Promise<boolean> {
		const game = await this.#open(now);
		if (!game || game.poster !== poster) return false;
		const moved = draft.at !== game.draft.at;
		if (picksPlace(game)) game.picksPlace = true;
		game.draft = draft;
		if (moved) game.room = null;
		if (host === 'me' && game.host === null) {
			game.host = poster;
			this.sql.exec('INSERT OR IGNORE INTO going (id, at) VALUES (?, ?)', poster, now);
			this.sql.exec('DELETE FROM waiting WHERE id = ?', poster);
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

	/**
	 * The poster cancels it: the others who were going or waiting, to tell. It says it is
	 * cancelled to them for a while; with nobody to tell, it is deleted at once.
	 */
	async cancel(
		poster: string,
		now = Date.now()
	): Promise<{ people: string[]; visibility: string[]; name: string; at: number } | undefined> {
		const game = await this.#open(now);
		if (!game || game.poster !== poster) return undefined;
		const { visibility, name, at } = game.draft;
		this.#leave(poster);
		const people = [...this.#people().map((p) => p.id), ...this.#waiting()];
		if (people.length) {
			this.sql.exec('DELETE FROM reminder');
			game.cancelled = Math.min(at + SCHEDULE_OVER_AFTER_MS, now + SCHEDULE_CANCELLED_MS);
			game.room = null;
			game.draft.visibility = [];
			this.#write(game);
		} else await this.#erase();
		return { people, visibility, name, at };
	}

	/**
	 * Says someone is going, or not. With every seat taken, or others waiting for one, `wait`
	 * puts them on the waiting list (plan M171) and anyone else is told it is 'full'. The host
	 * stays going. A seat given up is filled by `fillSeats`.
	 */
	async going(
		id: string,
		on: boolean,
		now: number,
		wait = false
	): Promise<'ok' | 'waiting' | 'full' | 'not-found' | 'host'> {
		const game = await (on ? this.#open(now) : this.#current(now));
		if (!game) return 'not-found';
		if (!on) {
			if (game.host === id) return 'host';
			this.#leave(id);
			return 'ok';
		}
		const people = this.#people();
		if (people.some((p) => p.id === id)) return 'ok';
		const waiting = this.#waiting();
		if (waiting.includes(id)) return 'waiting';
		if (people.length >= game.draft.seats || waiting.length) {
			if (!wait || waiting.length >= MAX_SCHEDULE_WAITING) return 'full';
			this.sql.exec('INSERT INTO waiting (id, at) VALUES (?, ?)', id, now);
			return 'waiting';
		}
		this.sql.exec('INSERT INTO going (id, at, seen) VALUES (?, ?, ?)', id, now, now);
		return 'ok';
	}

	/** Gives every free seat to whoever has waited longest: who got one, to tell. */
	async fillSeats(
		now: number
	): Promise<{ people: string[]; name: string; at: number } | undefined> {
		const game = await this.#open(now);
		if (!game) return undefined;
		const free = Math.max(0, game.draft.seats - this.#people().length);
		const people = this.#waiting().slice(0, free);
		for (const id of people) {
			this.sql.exec('DELETE FROM waiting WHERE id = ?', id);
			this.sql.exec('INSERT INTO going (id, at) VALUES (?, ?)', id, now);
		}
		return people.length ? { people, name: game.draft.name, at: game.draft.at } : undefined;
	}

	/** Someone going or waiting picks when to be reminded, 0 for never; false for anyone else. */
	async remind(id: string, minutes: ScheduleReminder, now: number): Promise<boolean> {
		const game = await this.#open(now);
		if (!game) return false;
		if (!this.#people().some((p) => p.id === id) && !this.#waiting().includes(id)) return false;
		if (!minutes) {
			this.sql.exec('DELETE FROM reminder WHERE id = ?', id);
			return true;
		}
		// One whose moment is past already isn't sent late; it waits for the next date, if any.
		const { at } = game.draft;
		this.sql.exec(
			'INSERT OR REPLACE INTO reminder (id, minutes, sent) VALUES (?, ?, ?)',
			id,
			minutes,
			reminderAhead(minutes, at, now) ? null : at
		);
		return true;
	}

	/** The poster shows someone going the place, or stops; false for anyone else. */
	async showPlace(poster: string, id: string, on: boolean, now: number): Promise<boolean> {
		const game = await this.#open(now);
		if (!game || game.poster !== poster) return false;
		if (!on) {
			this.sql.exec('DELETE FROM shown WHERE id = ?', id);
			return true;
		}
		if (!this.#people().some((p) => p.id === id)) return false;
		this.sql.exec('INSERT OR IGNORE INTO shown (id) VALUES (?)', id);
		return true;
	}

	/** Who to remind at `now`, each once for this start, and when to look again. */
	async dueReminders(now: number): Promise<DueReminders | undefined> {
		const game = await this.#open(now);
		if (!game) return undefined;
		const { name, at, repeats } = game.draft;
		const people = this.#reminders()
			.filter((row) => reminderDue(row, at, now))
			.map((row) => row.id);
		for (const id of people) this.sql.exec('UPDATE reminder SET sent = ? WHERE id = ?', at, id);
		return { name, at, people, next: nextReminder(this.#reminders(), at, repeats, now) ?? null };
	}

	/** Takes the host's place while it is needed, or gives it up; 'taken' when someone has it. */
	async host(id: string, take: boolean, now: number): Promise<'ok' | 'taken' | 'not-found'> {
		const game = await this.#open(now);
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
		this.sql.exec('DELETE FROM waiting WHERE id = ?', id);
		return 'ok';
	}

	/** The host opens the game in `room`: the people going, to tell. Undefined for anyone else. */
	async open(id: string, room: string, now: number): Promise<string[] | undefined> {
		const game = await this.#open(now);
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
			const people = [...this.#people().map((p) => p.id), ...this.#waiting()];
			await this.#erase();
			return { deleted: true, visibility: game.draft.visibility, people };
		}
		this.#leave(id);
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
