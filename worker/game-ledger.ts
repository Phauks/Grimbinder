/**
 * The admins' game history (Trevor, 2026-11-12, option B): one row for each game played in a
 * live room and one for each room opened, on every site, kept in the shared data Worker
 * (worker/data-service.ts) so production and the previews land in one list. No names, no
 * characters and no grimoire: the script's name, the table's size and how it finished.
 */
import { DurableObject } from 'cloudflare:workers';
import type {
	GameHistory,
	LedgerFinish,
	LedgerGame,
	LedgerRoom,
	LedgerSite
} from '../src/lib/core/sync/game-ledger.ts';
import {
	combineTallies,
	parseGameTally,
	SCRIPT_RATING_ID,
	type GameTally,
	type ScriptRating
} from '../src/lib/core/feedback/index.ts';
import type {
	AppCount,
	AppCounts,
	CountPeriod
} from '../src/lib/core/protocol/errors/counts-protocol.ts';
import type { CallDay } from '../src/lib/core/protocol/admin/call-days-protocol.ts';
import { addCount, createCounts, dropOldCounts, readCounts } from './app-counts.ts';
import {
	addToDay,
	CODES_REFUSED,
	createDayTotals,
	dayOf,
	readCallDays,
	saveCallDays
} from './day-totals.ts';
import { readFile, writeFile } from './copies/files.ts';
import { addRows, rowsOf, type Row } from './copies/rows.ts';
import { remote, type DataBinding } from './shared-data.ts';

export interface GameLedgerEnv {
	DATA?: DataBinding;
}

/** The one ledger, in the shared data Worker; undefined where that Worker isn't bound. */
export function gameLedger(env: GameLedgerEnv): GameLedgerApi | undefined {
	return env.DATA ? remote<GameLedgerApi>(env.DATA, 'ledger', 'all') : undefined;
}

/** What the app Worker calls; each call goes over the service binding as plain data. */
export interface GameLedgerApi {
	opened(room: LedgerRoom): Promise<void>;
	record(game: LedgerGame): Promise<void>;
	list(since?: number): Promise<GameHistory>;
	dropBefore(before: number): Promise<void>;
	rateGame(gameId: string, scriptId: string, tally: GameTally, now: number): Promise<void>;
	scriptRating(scriptId: string): Promise<ScriptRating>;
	count(count: AppCount, now: number): Promise<void>;
	counts(days: CountPeriod, now: number): Promise<AppCounts>;
	keepCallDays(days: CallDay[]): Promise<void>;
	callDays(): Promise<CallDay[]>;
	codesRefused(times: number, now: number): Promise<void>;
}

/** The longest a script name kept here may be. */
const MAX_SCRIPT = 120;

interface GameRow extends Record<string, SqlStorageValue> {
	id: string;
	site: string;
	room: string;
	started: number;
	ended: number;
	finish: string;
	script: string | null;
	official: number | null;
	players: number;
	phones: number;
	winner: string | null;
	reason: string | null;
}

type LedgerCopy = Record<'game' | 'room' | 'script_rating' | 'day_total', Row[]>;

export class GameLedger extends DurableObject implements GameLedgerApi {
	private readonly sql: SqlStorage;
	private readonly copies: R2Bucket;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env & { COPIES: R2Bucket }) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.copies = env.COPIES;
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS game (
				id TEXT PRIMARY KEY,
				site TEXT NOT NULL,
				room TEXT NOT NULL,
				started INTEGER NOT NULL,
				ended INTEGER NOT NULL,
				finish TEXT NOT NULL,
				script TEXT,
				official INTEGER,
				players INTEGER NOT NULL,
				phones INTEGER NOT NULL,
				winner TEXT,
				reason TEXT
			);
			CREATE INDEX IF NOT EXISTS game_ended ON game (ended);
			CREATE TABLE IF NOT EXISTS room (
				site TEXT NOT NULL,
				room TEXT NOT NULL,
				opened INTEGER NOT NULL
			);
			CREATE INDEX IF NOT EXISTS room_opened ON room (opened);
			CREATE TABLE IF NOT EXISTS script_rating (
				game TEXT PRIMARY KEY,
				script TEXT NOT NULL,
				tally TEXT NOT NULL,
				updated INTEGER NOT NULL
			);
			CREATE INDEX IF NOT EXISTS script_rating_script ON script_rating (script);
		`);
		createCounts(this.sql);
		createDayTotals(this.sql);
	}

	async opened(room: LedgerRoom): Promise<void> {
		this.sql.exec(
			'INSERT INTO room (site, room, opened) VALUES (?, ?, ?)',
			room.site,
			room.room,
			room.opened
		);
	}

	/** Adds a game, or replaces it when its room says it finished again (reopened, then over). */
	async record(game: LedgerGame): Promise<void> {
		this.sql.exec(
			`INSERT OR REPLACE INTO game
				(id, site, room, started, ended, finish, script, official, players, phones, winner, reason)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			game.id,
			game.site,
			game.room,
			game.started,
			game.ended,
			game.finish,
			game.script?.slice(0, MAX_SCRIPT) ?? null,
			game.official === undefined ? null : game.official ? 1 : 0,
			game.players,
			game.phones,
			game.winner ?? null,
			game.reason ?? null
		);
	}

	/** Games that ended and rooms that opened at or after `since`, newest first. */
	async list(since = 0): Promise<GameHistory> {
		const games = this.sql
			.exec<GameRow>('SELECT * FROM game WHERE ended >= ? ORDER BY ended DESC', since)
			.toArray()
			.map(readGame);
		const rooms = this.sql
			.exec<{ site: string; room: string; opened: number }>(
				'SELECT site, room, opened FROM room WHERE opened >= ? ORDER BY opened DESC',
				since
			)
			.toArray()
			.map((r): LedgerRoom => ({ site: r.site as LedgerSite, room: r.room, opened: r.opened }));
		return { games, rooms };
	}

	/** Deletes games that ended and rooms that opened before `before` (worker/time-limits.ts). */
	async dropBefore(before: number): Promise<void> {
		this.sql.exec('DELETE FROM game WHERE ended < ?', before);
		this.sql.exec('DELETE FROM room WHERE opened < ?', before);
	}

	/**
	 * A game's part of its script's public rating (Trevor, 2026-11-16): numbers only, keyed by
	 * a hash of the script's name and author. A game sent again replaces its own part.
	 */
	async rateGame(gameId: string, scriptId: string, raw: GameTally, now: number): Promise<void> {
		const tally = parseGameTally(raw);
		if (!tally || !SCRIPT_RATING_ID.test(scriptId) || !/^[\w-]{1,64}$/.test(gameId)) return;
		this.sql.exec(
			`INSERT INTO script_rating (game, script, tally, updated) VALUES (?, ?, ?, ?)
			 ON CONFLICT (game) DO UPDATE SET script = excluded.script, tally = excluded.tally,
			   updated = excluded.updated`,
			gameId,
			scriptId,
			JSON.stringify(tally),
			now
		);
	}

	/** A script's public rating over every game counted. */
	async scriptRating(scriptId: string): Promise<ScriptRating> {
		if (!SCRIPT_RATING_ID.test(scriptId)) return combineTallies([]);
		const tallies = this.sql
			.exec<{ tally: string }>('SELECT tally FROM script_rating WHERE script = ?', scriptId)
			.toArray()
			.flatMap((row) => {
				const tally = parseGameTally(JSON.parse(row.tally));
				return tally ? [tally] : [];
			});
		return combineTallies(tallies);
	}

	/** Adds one to an anonymous count (app-counts.ts). */
	async count(count: AppCount, now: number): Promise<void> {
		addCount(this.sql, count, now);
	}

	async codesRefused(times: number, now: number): Promise<void> {
		addToDay(this.sql, dayOf(now), CODES_REFUSED, times);
	}

	async counts(days: CountPeriod, now: number): Promise<AppCounts> {
		dropOldCounts(this.sql, now);
		return readCounts(this.sql, days, now);
	}

	/** The call data of each day, as Cloudflare measured it (call-days.ts). */
	async keepCallDays(days: CallDay[]): Promise<void> {
		saveCallDays(this.sql, days);
	}

	async callDays(): Promise<CallDay[]> {
		return readCallDays(this.sql);
	}

	async gameIds(): Promise<string[]> {
		return this.sql
			.exec<{ id: string }>('SELECT id FROM game')
			.toArray()
			.map((row) => row.id);
	}

	/** Writes the history's part of a nightly copy (worker/copies/), and says which games. */
	async saveCopy(path: string): Promise<string[]> {
		const copy: LedgerCopy = {
			game: rowsOf(this.sql, 'game'),
			room: rowsOf(this.sql, 'room'),
			script_rating: rowsOf(this.sql, 'script_rating'),
			day_total: rowsOf(this.sql, 'day_total')
		};
		await writeFile(this.copies, path, copy);
		return copy.game.map((row) => String(row.id));
	}

	/** Puts back every game, room and rating of a copy that is gone; how many games. */
	async putBack(path: string): Promise<number> {
		const copy = await readFile<LedgerCopy>(this.copies, path);
		if (!copy) return 0;
		// A room has no key of its own, so one already here is told by all it says.
		const said = (row: Row) => `${row.site} ${row.room} ${row.opened}`;
		const here = new Set(rowsOf(this.sql, 'room').map(said));
		addRows(
			this.sql,
			'room',
			copy.room.filter((row) => !here.has(said(row)))
		);
		addRows(this.sql, 'script_rating', copy.script_rating);
		// A copy made before 2026-12-23 has none.
		addRows(this.sql, 'day_total', copy.day_total ?? []);
		return addRows(this.sql, 'game', copy.game);
	}
}

function readGame(row: GameRow): LedgerGame {
	const game: LedgerGame = {
		id: row.id,
		site: row.site as LedgerSite,
		room: row.room,
		started: row.started,
		ended: row.ended,
		finish: row.finish as LedgerFinish,
		players: row.players,
		phones: row.phones
	};
	if (row.script !== null) game.script = row.script;
	if (row.official !== null) game.official = row.official === 1;
	if (row.winner === 'good' || row.winner === 'evil') game.winner = row.winner;
	if (row.reason !== null) game.reason = row.reason;
	return game;
}
