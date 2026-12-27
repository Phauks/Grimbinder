/**
 * What a chat keeps about its people coming and going (Trevor, 2026-12-27: "People entering or
 * leaving the chats should be identified within the chats"), and what each may see of it: apart
 * from chat.ts, on that object's own storage.
 */
import {
	withoutHistory,
	withoutReactionsOf,
	type ChatEvent,
	type ChatLine
} from '../../src/lib/core/sync/chat-lines.ts';

/** What someone in a chat sees of it. */
export interface Sight {
	/** Lines from here on. */
	from: number;
	/** When they were asked: of a line from before, only its words as they are now. */
	asked: number;
	/** Whose lines from before they were asked are left out, with nothing said about it. */
	without: readonly string[];
}

/** All of it: for the two of a pair, a group's members and the server itself. */
export const WHOLE: Sight = { from: 0, asked: 0, without: [] };

/** Holds for the lines of `line` that a sight takes in, with `sightValues`. */
export const IN_SIGHT = `(at >= ? OR (at >= ? AND sender NOT IN (SELECT value FROM json_each(?))))`;
export const sightValues = ({ asked, from, without }: Sight): SqlStorageValue[] => [
	asked,
	from,
	JSON.stringify(without)
];

/**
 * `line` as that sight has it: someone asked in after it gets neither what it said before an edit
 * nor how the people left out reacted.
 */
export const asSeen = (line: ChatLine, sight: Sight): ChatLine =>
	line.at < sight.asked ? withoutReactionsOf(withoutHistory(line), new Set(sight.without)) : line;

/** Holds for a message. An event is a line too: without words, or with the chat's new name. */
export const NOT_EVENT = 'id NOT IN (SELECT line FROM event)';

const TABLES = `
	-- Lines that aren't messages: someone came or went, or the chat got a name.
	CREATE TABLE IF NOT EXISTS event (
		line INTEGER PRIMARY KEY,
		kind TEXT NOT NULL,
		history INTEGER NOT NULL
	);
	-- Who else one is about: those who were asked.
	CREATE TABLE IF NOT EXISTS event_who (line INTEGER NOT NULL, who TEXT NOT NULL);
	CREATE INDEX IF NOT EXISTS event_who_line ON event_who (line);
	-- Who was asked in with the lines from before, and from when on.
	CREATE TABLE IF NOT EXISTS earlier (id TEXT PRIMARY KEY, since INTEGER NOT NULL);
	CREATE TABLE IF NOT EXISTS left_out (
		id TEXT NOT NULL,
		writer TEXT NOT NULL,
		PRIMARY KEY (id, writer)
	);
	-- Who was asked in by someone they share that other chat with.
	CREATE TABLE IF NOT EXISTS shares (id TEXT PRIMARY KEY, chat TEXT NOT NULL);
	-- The people here know that those added later may see earlier lines.
	CREATE TABLE IF NOT EXISTS told_of_history (id INTEGER PRIMARY KEY CHECK (id = 1));
`;

/** What `Comings` adds to a member of the chat. */
export interface CameWith {
	/** Set for someone asked in with earlier lines: they see them from here on. */
	earlier?: number;
	leftOut: string[];
	/** The other chat they share with who asked them. */
	shares?: string;
}

export class Comings {
	constructor(private readonly sql: SqlStorage) {}

	createTables(): void {
		this.sql.exec(TABLES);
	}

	/** Line `line` is about this. */
	note(line: number, { kind, who = [], history }: ChatEvent): void {
		this.sql.exec(
			'INSERT INTO event (line, kind, history) VALUES (?, ?, ?)',
			line,
			kind,
			history ? 1 : 0
		);
		for (const id of who)
			this.sql.exec('INSERT INTO event_who (line, who) VALUES (?, ?)', line, id);
	}

	/** The events among these lines (their ids as one JSON value). */
	of(ids: string): Map<number, ChatEvent> {
		const found = new Map<number, ChatEvent>();
		for (const { line, kind, history } of this.sql.exec<{
			line: number;
			kind: ChatEvent['kind'];
			history: number;
		}>(
			'SELECT line, kind, history FROM event WHERE line IN (SELECT value FROM json_each(?))',
			ids
		)) {
			found.set(line, { kind, ...(history ? { history: true as const } : {}) });
		}
		for (const { line, who } of this.sql.exec<{ line: number; who: string }>(
			'SELECT line, who FROM event_who WHERE line IN (SELECT value FROM json_each(?)) ORDER BY rowid',
			ids
		)) {
			const event = found.get(line);
			if (event) event.who = [...(event.who ?? []), who];
		}
		return found;
	}

	/** Whether the chat says that `id` joined it, so that it may say that they left. */
	saysJoined(id: string): boolean {
		return (
			this.sql
				.exec(
					`SELECT 1 FROM event JOIN line ON line.id = event.line
					WHERE sender = ? AND kind = 'joined' LIMIT 1`,
					id
				)
				.toArray().length > 0
		);
	}

	/** `id` was asked in with the lines from `since` on, but not those of `without`. */
	letSee(id: string, since: number, without: readonly string[]): void {
		this.sql.exec('INSERT OR REPLACE INTO earlier (id, since) VALUES (?, ?)', id, since);
		this.leaveOut(id, without);
	}

	leaveOut(id: string, writers: readonly string[]): void {
		for (const writer of writers) {
			this.sql.exec('INSERT OR IGNORE INTO left_out (id, writer) VALUES (?, ?)', id, writer);
		}
	}

	share(id: string, chat: string): void {
		this.sql.exec('INSERT OR REPLACE INTO shares (id, chat) VALUES (?, ?)', id, chat);
	}

	/** How everyone who came in some special way did. */
	all(): Map<string, CameWith> {
		const all = new Map<string, CameWith>();
		const of = (id: string) => {
			const found = all.get(id) ?? { leftOut: [] };
			all.set(id, found);
			return found;
		};
		for (const { id, since } of this.sql.exec<{ id: string; since: number }>(
			'SELECT id, since FROM earlier'
		)) {
			of(id).earlier = since;
		}
		for (const { id, writer } of this.sql.exec<{ id: string; writer: string }>(
			'SELECT id, writer FROM left_out'
		)) {
			of(id).leftOut.push(writer);
		}
		for (const { id, chat } of this.sql.exec<{ id: string; chat: string }>(
			'SELECT id, chat FROM shares'
		)) {
			of(id).shares = chat;
		}
		return all;
	}

	/** `id` left: how they came in goes. The lines about it stay. */
	left(id: string): void {
		for (const table of ['earlier', 'left_out', 'shares']) {
			this.sql.exec(`DELETE FROM ${table} WHERE id = ?`, id);
		}
	}

	/** `id`'s account was deleted. Returns the lines that were about nobody else. */
	forget(id: string): number[] {
		this.left(id);
		this.sql.exec('DELETE FROM left_out WHERE writer = ?', id);
		this.sql.exec('DELETE FROM event_who WHERE who = ?', id);
		return this.sql
			.exec<{ line: number }>(
				`SELECT line FROM event WHERE kind IN ('started', 'asked')
				AND line NOT IN (SELECT line FROM event_who)`
			)
			.toArray()
			.map(({ line }) => line);
	}

	/** Whether the people here still have to be told that history can be shared; told from now on. */
	tellOfHistory(): boolean {
		return this.sql.exec('INSERT OR IGNORE INTO told_of_history (id) VALUES (1)').rowsWritten > 0;
	}

	/** What the chat says about `id`, for "Download my data", with the name they gave it. */
	about(
		id: string
	): { what: ChatEvent['kind']; at: number; by: 'you' | 'someone else'; name?: string }[] {
		return this.sql
			.exec<{ kind: ChatEvent['kind']; at: number; sender: string; text: string }>(
				`SELECT kind, at, sender, text FROM event JOIN line ON line.id = event.line
				WHERE sender = ?1 OR line.id IN (SELECT line FROM event_who WHERE who = ?1)
				ORDER BY line.id`,
				id
			)
			.toArray()
			.map(({ kind, at, sender, text }) => ({
				what: kind,
				at,
				by: sender === id ? 'you' : 'someone else',
				...(kind === 'named' && { name: text })
			}));
	}
}
