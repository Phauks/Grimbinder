/** The tables of one chat, and its lines read with everything kept about them (chat.ts). */
import type { ChatCard, ChatLine } from '../../src/lib/core/sync/chat-lines.ts';
import { REACTIONS, type Reaction } from '../../src/lib/core/sync/room-chat.ts';
import { ACCOUNT_SCOPE } from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { keepAside } from '../set-aside.ts';
import type { Comings } from './comings.ts';

export const CHAT_TABLES = `
	CREATE TABLE IF NOT EXISTS info (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		kind TEXT NOT NULL,
		name TEXT NOT NULL,
		off INTEGER NOT NULL DEFAULT 0
	);
	CREATE TABLE IF NOT EXISTS member (
		id TEXT PRIMARY KEY,
		state TEXT NOT NULL,
		asked_by TEXT,
		since INTEGER NOT NULL
	);
	-- When each account last read the chat. Never shown to anyone else. By
	-- channel, as lines are: 0 is a group's first, and every other chat's only one.
	CREATE TABLE IF NOT EXISTS seen (
		id TEXT NOT NULL,
		channel INTEGER NOT NULL DEFAULT 0,
		at INTEGER NOT NULL,
		PRIMARY KEY (id, channel)
	);
	CREATE TABLE IF NOT EXISTS line (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		sender TEXT NOT NULL,
		text TEXT NOT NULL,
		at INTEGER NOT NULL,
		reply_to INTEGER,
		channel INTEGER NOT NULL DEFAULT 0
	);
	CREATE INDEX IF NOT EXISTS line_at ON line (at);
	CREATE INDEX IF NOT EXISTS line_channel ON line (channel, id);
	-- A group's channels. The first is there without a row, until it is named. A number is
	-- never used again, so nothing kept about a deleted channel fits a later one.
	CREATE TABLE IF NOT EXISTS channel (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		name TEXT NOT NULL
	);
	-- Which of its channels are voice channels.
	CREATE TABLE IF NOT EXISTS voice_channel (
		channel INTEGER PRIMARY KEY
	);
	-- The headings a group's channels are under, and where its owner put each channel. One without
	-- a row there comes last of those with no heading.
	CREATE TABLE IF NOT EXISTS heading (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		name TEXT NOT NULL,
		position INTEGER NOT NULL
	);
	CREATE TABLE IF NOT EXISTS placed (
		channel INTEGER PRIMARY KEY,
		heading INTEGER,
		position INTEGER NOT NULL
	);
	-- The threads on messages in a group's channels (threads.ts): the message, the channel it is
	-- in, and when the thread was last written in.
	CREATE TABLE IF NOT EXISTS thread (
		root INTEGER PRIMARY KEY,
		channel INTEGER NOT NULL,
		at INTEGER NOT NULL
	);
	CREATE TABLE IF NOT EXISTS mute (
		id TEXT NOT NULL,
		channel INTEGER NOT NULL,
		PRIMARY KEY (id, channel)
	);
	-- Who knows that their yes to a group's chat covers its channels.
	CREATE TABLE IF NOT EXISTS knows_channels (id TEXT PRIMARY KEY);
	-- Members who said yes to questions about a ruling (worker/rulings/), apart from the chat.
	CREATE TABLE IF NOT EXISTS ruler (id TEXT PRIMARY KEY);
	-- Who is notified of new lines with the app closed, and when each channel last did so.
	CREATE TABLE IF NOT EXISTS notify (id TEXT PRIMARY KEY);
	CREATE TABLE IF NOT EXISTS notified (
		id TEXT NOT NULL,
		channel INTEGER NOT NULL,
		at INTEGER NOT NULL,
		PRIMARY KEY (id, channel)
	);
	-- What an edited line said before, and when it was replaced.
	CREATE TABLE IF NOT EXISTS version (
		line INTEGER NOT NULL,
		text TEXT NOT NULL,
		at INTEGER NOT NULL
	);
	CREATE INDEX IF NOT EXISTS version_line ON version (line);
	-- What a line that is a script, an invite or a Workshop item leads to.
	CREATE TABLE IF NOT EXISTS card (
		line INTEGER PRIMARY KEY,
		kind TEXT NOT NULL,
		target TEXT NOT NULL
	);
	CREATE TABLE IF NOT EXISTS reaction (
		line INTEGER NOT NULL,
		who TEXT NOT NULL,
		emoji TEXT NOT NULL,
		PRIMARY KEY (line, emoji, who)
	);
	-- The pinned lines. Not who pinned them: nothing shows it.
	CREATE TABLE IF NOT EXISTS pin (line INTEGER PRIMARY KEY);
`;

/** The tables that keep something about a line, by its id in `line`. */
const OF_LINE = ['version', 'reaction', 'pin', 'card', 'event', 'event_who'] as const;
/** The tables that keep something of a person, by theirs in `id`. */
const BY_ID = ['seen', 'mute', 'knows_channels', 'notify', 'notified', 'member', 'ruler'] as const;

/** Deletes the lines `where` holds for, with everything kept about them. */
export function dropLines(sql: SqlStorage, where: string, value: SqlStorageValue): void {
	for (const table of OF_LINE) {
		sql.exec(`DELETE FROM ${table} WHERE line IN (SELECT id FROM line WHERE ${where})`, value);
	}
	sql.exec(`DELETE FROM line WHERE ${where}`, value);
}

/** Takes someone out of the chat, with everything they wrote. */
export function dropPerson(sql: SqlStorage, comings: Comings, id: string): void {
	dropLines(sql, 'sender = ?', id);
	for (const line of comings.forget(id)) dropLines(sql, 'id = ?', line);
	sql.exec('DELETE FROM reaction WHERE who = ?', id);
	for (const table of BY_ID) sql.exec(`DELETE FROM ${table} WHERE id = ?`, id);
	sql.exec('UPDATE member SET asked_by = NULL WHERE asked_by = ?', id);
}

/** Keeps all that `dropPerson` is about to delete, for an account that may come back. */
export function keepPerson(sql: SqlStorage, id: string): void {
	const own = 'SELECT id FROM line WHERE sender = ?';
	// Lines that say someone asked them in, which go when they were about nobody else.
	const about = `SELECT line FROM event_who WHERE who = ? AND line NOT IN (${own})`;
	keepAside(sql, id, 'line', 'sender = ?', id);
	keepAside(sql, id, 'line', `id IN (${about})`, id, id);
	for (const table of OF_LINE) keepAside(sql, id, table, `line IN (${own})`, id);
	keepAside(sql, id, 'event', `line IN (${about})`, id, id);
	for (const table of ['reaction', 'event_who'])
		keepAside(sql, id, table, `who = ? AND line NOT IN (${own})`, id, id);
	for (const table of [...BY_ID, 'earlier', 'shares']) keepAside(sql, id, table, 'id = ?', id);
	keepAside(sql, id, 'left_out', 'id = ? OR writer = ?', id, id);
}

/** A line as it is stored. */
export type Row = {
	id: number;
	sender: string;
	text: string;
	at: number;
	reply_to: number | null;
};

/** Those lines with their earlier versions, cards, reactions and pins, and what an event is. */
export function withDetails(sql: SqlStorage, comings: Comings, rows: Row[]): ChatLine[] {
	if (!rows.length) return [];
	// As one JSON value: a statement takes only so many bound values.
	const ids = JSON.stringify(rows.map((row) => row.id));
	const lines = new Map(
		rows.map(({ id, sender, text, at, reply_to: replyTo }): [number, ChatLine] => [
			id,
			{
				id: String(id),
				from: sender,
				text,
				at,
				scope: ACCOUNT_SCOPE,
				...(replyTo === null ? {} : { replyTo: String(replyTo) })
			}
		])
	);
	for (const { line, text, at } of sql.exec<{ line: number; text: string; at: number }>(
		'SELECT line, text, at FROM version WHERE line IN (SELECT value FROM json_each(?)) ORDER BY rowid',
		ids
	)) {
		const of = lines.get(line);
		if (of) of.history = [...(of.history ?? []), { text, at }];
	}
	for (const { line, kind } of sql.exec<{ line: number; kind: ChatCard }>(
		'SELECT line, kind FROM card WHERE line IN (SELECT value FROM json_each(?))',
		ids
	)) {
		const of = lines.get(line);
		if (of) of.card = kind;
	}
	for (const { line, who, emoji } of sql.exec<{
		line: number;
		who: string;
		emoji: string;
	}>(
		'SELECT line, who, emoji FROM reaction WHERE line IN (SELECT value FROM json_each(?)) ORDER BY rowid',
		ids
	)) {
		const of = lines.get(line);
		if (!of || !REACTIONS.includes(emoji as Reaction)) continue;
		const key = emoji as Reaction;
		of.reactions = { ...of.reactions, [key]: [...(of.reactions?.[key] ?? []), who] };
	}
	for (const { line } of sql.exec<{ line: number }>(
		'SELECT line FROM pin WHERE line IN (SELECT value FROM json_each(?))',
		ids
	)) {
		const of = lines.get(line);
		if (of) of.pinned = true;
	}
	for (const { root, sender, n } of sql.exec<{ root: number; sender: string; n: number }>(
		`SELECT -channel AS root, sender, COUNT(*) AS n FROM line
		WHERE channel IN (SELECT -value FROM json_each(?)) GROUP BY channel, sender`,
		ids
	)) {
		const of = lines.get(root);
		if (of) of.replies = { ...of.replies, [sender]: n };
	}
	for (const [line, event] of comings.of(ids)) lines.get(line)!.event = event;
	return [...lines.values()];
}
