import { DurableObject } from 'cloudflare:workers';
import type { ChatCard, ChatLine } from '../../src/lib/core/sync/chat-lines.ts';
import { TypingPace } from '../../src/lib/core/sync/chat-typing.ts';
import type { CardTarget } from '../../src/lib/core/protocol/messages/cards-protocol.ts';
import {
	CHAT_BURST,
	CHAT_WINDOW_MS,
	REACTIONS,
	type Reaction
} from '../../src/lib/core/sync/room-chat.ts';
import { MESSAGE_PUSH_AGAIN_MS } from '../../src/lib/core/sync/message-push.ts';
import {
	ACCOUNT_SCOPE,
	LINES_PER_PAGE,
	MESSAGE_TTL_MS,
	type ChatKind
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ChatMember {
	id: string;
	/** `asked`: a friend asked them in and they haven't answered. */
	state: 'in' | 'asked';
	/** Who asked them. */
	by: string | null;
	/** They see lines from here on: when they were asked. */
	since: number;
}

export interface Channel {
	id: number;
	/** Empty for none: the app then calls it by a name of its own. */
	name: string;
}

/** A channel as one account's list shows it. */
export interface ChannelSummary extends Channel {
	unread: number;
	muted: boolean;
}

export interface ChatInfo {
	kind: ChatKind;
	name: string;
	/** A group's owner turned its chat off. */
	off: boolean;
	/** A group's channels, the first (0) first. Other chats have just that one. */
	channels: Channel[];
	/** Empty for a group: its members are the group's own (worker/friends/group.ts). */
	members: ChatMember[];
}

type Row = { id: number; sender: string; text: string; at: number; reply_to: number | null };

/**
 * One chat between accounts (messages-protocol.ts), named by its id: who is in it, what they
 * wrote, and how far each has read. Who may call what is checked first, in messages.ts. A line
 * lives only here, so deleting it deletes it for everyone, and each goes a year after it was sent.
 */
export class AccountChatRoom extends DurableObject {
	private readonly sql: SqlStorage;
	private readonly typingPace = new TypingPace();

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.createTables();
	}

	private createTables(): void {
		this.sql.exec(`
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
		`);
	}

	/** Opens the chat; one that is open already stays as it is. */
	async start(kind: ChatKind, name: string, members: ChatMember[]): Promise<void> {
		if (this.sql.exec('SELECT 1 FROM info').toArray().length) return;
		this.sql.exec('INSERT INTO info (id, kind, name) VALUES (1, ?, ?)', kind, name);
		await this.ask(members);
	}

	/** Puts people in, or asks them; someone in it or asked already stays as they are. */
	async ask(members: ChatMember[]): Promise<void> {
		for (const { id, state, by, since } of members) {
			this.sql.exec(
				'INSERT OR IGNORE INTO member (id, state, asked_by, since) VALUES (?, ?, ?, ?)',
				id,
				state,
				by,
				since
			);
		}
	}

	/** Someone asked joins. False when they weren't asked. */
	async join(id: string): Promise<boolean> {
		return (
			this.sql.exec("UPDATE member SET state = 'in' WHERE id = ? AND state = 'asked'", id)
				.rowsWritten > 0
		);
	}

	/**
	 * Someone leaves, or says no. What they wrote stays; what they muted or are notified of goes,
	 * and their yes to its members' questions.
	 */
	async leave(id: string): Promise<void> {
		for (const table of ['member', 'mute', 'notify', 'notified', 'ruler']) {
			this.sql.exec(`DELETE FROM ${table} WHERE id = ?`, id);
		}
	}

	async info(): Promise<ChatInfo | undefined> {
		const row = this.sql
			.exec<{ kind: ChatKind; name: string; off: number }>('SELECT kind, name, off FROM info')
			.toArray()[0];
		if (!row) return undefined;
		const members = this.sql
			.exec<{ id: string; state: 'in' | 'asked'; asked_by: string | null; since: number }>(
				'SELECT id, state, asked_by, since FROM member ORDER BY since, rowid'
			)
			.toArray()
			.map(({ id, state, asked_by: by, since }) => ({ id, state, by, since }));
		return {
			kind: row.kind,
			name: row.name,
			off: row.off === 1,
			channels: this.channels(),
			members
		};
	}

	private channels(): Channel[] {
		const named = this.sql
			.exec<{ id: number; name: string }>('SELECT id, name FROM channel ORDER BY id')
			.toArray();
		return named[0]?.id === 0 ? named : [{ id: 0, name: '' }, ...named];
	}

	/** Adds a channel; undefined when there are `most` already. */
	async addChannel(name: string, most: number): Promise<number | undefined> {
		if (this.channels().length >= most) return undefined;
		return this.sql
			.exec<{ id: number }>('INSERT INTO channel (name) VALUES (?) RETURNING id', name)
			.one().id;
	}

	async nameChannel(channel: number, name: string): Promise<void> {
		this.sql.exec(
			`INSERT INTO channel (id, name) VALUES (?, ?)
			ON CONFLICT (id) DO UPDATE SET name = excluded.name`,
			channel,
			name
		);
	}

	/** A channel goes, with everything written in it. */
	async deleteChannel(channel: number): Promise<void> {
		this.dropLines('channel = ?', channel);
		for (const table of ['seen', 'mute', 'notified']) {
			this.sql.exec(`DELETE FROM ${table} WHERE channel = ?`, channel);
		}
		this.sql.exec('DELETE FROM channel WHERE id = ?', channel);
	}

	async mute(me: string, channel: number, on: boolean): Promise<void> {
		this.sql.exec(
			on
				? 'INSERT OR IGNORE INTO mute (id, channel) VALUES (?, ?)'
				: 'DELETE FROM mute WHERE id = ? AND channel = ?',
			me,
			channel
		);
	}

	/** Whether `me` is notified of new lines with the app closed. */
	async notify(me: string, on: boolean): Promise<void> {
		this.sql.exec(
			on ? 'INSERT OR IGNORE INTO notify (id) VALUES (?)' : 'DELETE FROM notify WHERE id = ?',
			me
		);
		// Turned on again, the next line is told of, however lately one was.
		if (on) this.sql.exec('DELETE FROM notified WHERE id = ?', me);
	}

	/**
	 * Who a line in `channel` is to be pushed to: those in the chat who asked for it, don't mute
	 * the channel, and weren't told of it since they last read it, or not for a while.
	 */
	async toNotify(channel: number, now: number): Promise<string[]> {
		return this.sql
			.exec<{ id: string }>(
				`SELECT notify.id FROM notify
				JOIN member ON member.id = notify.id AND member.state = 'in'
				LEFT JOIN notified ON notified.id = notify.id AND notified.channel = ?1
				LEFT JOIN seen ON seen.id = notify.id AND seen.channel = ?1
				WHERE NOT EXISTS (SELECT 1 FROM mute WHERE mute.id = notify.id AND mute.channel = ?1)
				AND (notified.at IS NULL OR seen.at >= notified.at OR notified.at <= ?2)`,
				channel,
				now - MESSAGE_PUSH_AGAIN_MS
			)
			.toArray()
			.map((row) => row.id);
	}

	/** These accounts are being told of a line in `channel`. */
	async notified(channel: number, ids: string[], now: number): Promise<void> {
		for (const id of ids) {
			this.sql.exec(
				'INSERT OR REPLACE INTO notified (id, channel, at) VALUES (?, ?, ?)',
				id,
				channel,
				now
			);
		}
	}

	/** `me` knows that their yes to the chat covers its channels. */
	async knowChannels(me: string): Promise<void> {
		this.sql.exec('INSERT OR IGNORE INTO knows_channels (id) VALUES (?)', me);
	}

	/** Whether `me` gets questions about a ruling from this group. */
	async takeRulings(me: string, on: boolean): Promise<void> {
		this.sql.exec(
			on ? 'INSERT OR IGNORE INTO ruler (id) VALUES (?)' : 'DELETE FROM ruler WHERE id = ?',
			me
		);
	}

	/** The members who said yes to those questions. */
	async rulers(): Promise<string[]> {
		return this.sql
			.exec<{ id: string }>('SELECT id FROM ruler ORDER BY rowid')
			.toArray()
			.map(({ id }) => id);
	}

	async switchOff(off: boolean): Promise<void> {
		this.sql.exec('UPDATE info SET off = ?', off ? 1 : 0);
	}

	private withDetails(rows: Row[]): ChatLine[] {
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
		for (const { line, text, at } of this.sql.exec<{ line: number; text: string; at: number }>(
			'SELECT line, text, at FROM version WHERE line IN (SELECT value FROM json_each(?)) ORDER BY rowid',
			ids
		)) {
			const of = lines.get(line);
			if (of) of.history = [...(of.history ?? []), { text, at }];
		}
		for (const { line, kind } of this.sql.exec<{ line: number; kind: ChatCard }>(
			'SELECT line, kind FROM card WHERE line IN (SELECT value FROM json_each(?))',
			ids
		)) {
			const of = lines.get(line);
			if (of) of.card = kind;
		}
		for (const { line, who, emoji } of this.sql.exec<{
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
		for (const { line } of this.sql.exec<{ line: number }>(
			'SELECT line FROM pin WHERE line IN (SELECT value FROM json_each(?))',
			ids
		)) {
			const of = lines.get(line);
			if (of) of.pinned = true;
		}
		return [...lines.values()];
	}

	/** One line as it is now, if it is in that channel. */
	private line(channel: number, id: number): ChatLine | undefined {
		return this.withDetails(
			this.sql
				.exec<Row>(
					'SELECT id, sender, text, at, reply_to FROM line WHERE id = ? AND channel = ?',
					id,
					channel
				)
				.toArray()
		)[0];
	}

	/**
	 * A channel's newest page of lines sent from `since` on, oldest first; `before` a line, the
	 * page before it.
	 */
	async lines(
		channel: number,
		since: number,
		before?: number
	): Promise<{ lines: ChatLine[]; more: boolean }> {
		const rows = this.sql
			.exec<Row>(
				`SELECT id, sender, text, at, reply_to FROM line
				WHERE channel = ? AND at >= ? AND id < ? ORDER BY id DESC LIMIT ?`,
				channel,
				since,
				before ?? Number.MAX_SAFE_INTEGER,
				LINES_PER_PAGE + 1
			)
			.toArray();
		const more = rows.length > LINES_PER_PAGE;
		return { lines: this.withDetails(rows.slice(0, LINES_PER_PAGE).reverse()), more };
	}

	/** A channel's pinned lines sent from `since` on, oldest first. */
	async pins(channel: number, since: number): Promise<ChatLine[]> {
		return this.withDetails(
			this.sql
				.exec<Row>(
					`SELECT id, sender, text, at, reply_to FROM line JOIN pin ON pin.line = line.id
					WHERE channel = ? AND at >= ? ORDER BY id`,
					channel,
					since
				)
				.toArray()
		);
	}

	/**
	 * The chat as `me`'s list shows it, leaving out `hidden`'s lines: its newest line and which
	 * channel that is in, and what is unread in each. In a channel they never opened, lines count
	 * as unread from `since` on. A muted channel counts nothing, and its newest line shows only
	 * when every channel is muted.
	 */
	async summary(
		me: string,
		hidden: string[],
		visibleFrom: number,
		since: number
	): Promise<{
		last?: ChatLine;
		lastIn: number;
		channels: ChannelSummary[];
		knowsChannels: boolean;
		notify: boolean;
	}> {
		// The ids as one JSON value: a statement takes only so many bound values.
		const out = JSON.stringify(hidden);
		const muted = new Set(
			this.sql
				.exec<{ channel: number }>('SELECT channel FROM mute WHERE id = ?', me)
				.toArray()
				.map(({ channel }) => channel)
		);
		const channels = this.channels().map(({ id, name }): ChannelSummary => {
			this.sql.exec(
				'INSERT OR IGNORE INTO seen (id, channel, at) VALUES (?, ?, ?)',
				me,
				id,
				since - 1
			);
			if (muted.has(id)) return { id, name, unread: 0, muted: true };
			const { n } = this.sql
				.exec<{ n: number }>(
					`SELECT COUNT(*) AS n FROM line WHERE channel = ? AND at >= ?
					AND at > (SELECT at FROM seen WHERE id = ? AND channel = ?)
					AND sender != ? AND sender NOT IN (SELECT value FROM json_each(?))`,
					id,
					visibleFrom,
					me,
					id,
					me,
					out
				)
				.one();
			return { id, name, unread: n, muted: false };
		});
		const heard = channels.filter((channel) => !channel.muted);
		const last = (heard.length ? heard : channels)
			.flatMap(({ id: channel }) =>
				this.sql
					.exec<Row>(
						`SELECT id, sender, text, at, reply_to FROM line
						WHERE channel = ? AND at >= ? AND sender NOT IN (SELECT value FROM json_each(?))
						ORDER BY id DESC LIMIT 1`,
						channel,
						visibleFrom,
						out
					)
					.toArray()
					.map((row) => ({ row, channel }))
			)
			.reduce<{ row: Row; channel: number } | undefined>(
				(newest, one) => (newest && newest.row.id > one.row.id ? newest : one),
				undefined
			);
		return {
			...(last ? { last: this.withDetails([last.row])[0] } : {}),
			lastIn: last?.channel ?? 0,
			channels,
			knowsChannels:
				this.sql.exec('SELECT 1 FROM knows_channels WHERE id = ?', me).toArray().length > 0,
			notify: this.sql.exec('SELECT 1 FROM notify WHERE id = ?', me).toArray().length > 0
		};
	}

	/** Read a channel up to `at`; never back. */
	async read(me: string, channel: number, at: number): Promise<void> {
		this.sql.exec(
			`INSERT INTO seen (id, channel, at) VALUES (?, ?, ?)
			ON CONFLICT (id, channel) DO UPDATE SET at = MAX(at, excluded.at)`,
			me,
			channel,
			at
		);
	}

	/**
	 * Accounts that read the chat since then, or are notified of it: who a big group's new lines
	 * are sent to at once.
	 */
	async readers(since: number): Promise<string[]> {
		return this.sql
			.exec<{ id: string }>('SELECT id FROM seen WHERE at >= ? UNION SELECT id FROM notify', since)
			.toArray()
			.map((row) => row.id);
	}

	/** Whether to pass on that `me` types now (or stopped), or drop it as one was just passed on. Stores nothing. */
	typing(me: string, now: number, stop: boolean): boolean {
		return this.typingPace.allows(me, now, stop);
	}

	/** Adds a line, with what it leads to if it is a card; undefined when its sender has just sent too many. */
	async send(
		me: string,
		channel: number,
		text: string,
		replyTo: number | undefined,
		now: number,
		card?: CardTarget
	): Promise<ChatLine | undefined> {
		const { n } = this.sql
			.exec<{ n: number }>(
				'SELECT COUNT(*) AS n FROM line WHERE at > ? AND sender = ?',
				now - CHAT_WINDOW_MS,
				me
			)
			.one();
		if (n >= CHAT_BURST) return undefined;
		const { id } = this.sql
			.exec<{ id: number }>(
				`INSERT INTO line (sender, text, at, reply_to, channel) VALUES (?, ?, ?, ?, ?)
				RETURNING id`,
				me,
				text,
				now,
				replyTo ?? null,
				channel
			)
			.one();
		if (card) {
			this.sql.exec(
				'INSERT INTO card (line, kind, target) VALUES (?, ?, ?)',
				id,
				card.kind,
				card.target
			);
		}
		await this.read(me, channel, now);
		if ((await this.ctx.storage.getAlarm()) === null) {
			await this.ctx.storage.setAlarm(now + MESSAGE_TTL_MS);
		}
		return this.line(channel, id);
	}

	/** Changes `me`'s own words, keeping what they said; undefined for anyone else's, and for a card. */
	async edit(
		me: string,
		channel: number,
		id: number,
		text: string,
		now: number
	): Promise<ChatLine | undefined> {
		const line = this.line(channel, id);
		if (line?.from !== me || line.card) return undefined;
		if (line.text === text) return line;
		this.sql.exec('INSERT INTO version (line, text, at) VALUES (?, ?, ?)', id, line.text, now);
		this.sql.exec('UPDATE line SET text = ? WHERE id = ?', text, id);
		return this.line(channel, id);
	}

	/** What a card sent from `since` on leads to. */
	async card(
		channel: number,
		id: number,
		since: number
	): Promise<(CardTarget & { at: number }) | undefined> {
		return this.sql
			.exec<{ kind: ChatCard; target: string; at: number }>(
				`SELECT kind, target, at FROM card JOIN line ON line.id = card.line
				WHERE line.id = ? AND channel = ? AND at >= ?`,
				id,
				channel,
				since
			)
			.toArray()[0];
	}

	/** Who wrote a line sent from `since` on, and what it says. */
	async wrote(
		channel: number,
		id: number,
		since: number
	): Promise<{ from: string; text: string } | undefined> {
		const line = this.line(channel, id);
		return line && line.at >= since ? { from: line.from, text: line.text } : undefined;
	}

	/** Deletes a line, `me`'s own unless they may delete `any`. False when there was none. */
	async deleteLine(me: string, channel: number, id: number, any: boolean): Promise<boolean> {
		const line = this.line(channel, id);
		if (!line || (line.from !== me && !any)) return false;
		this.dropLines('id = ?', id);
		return true;
	}

	/**
	 * Adds or takes back a reaction; undefined when there is no such line, or it was sent before
	 * `since`, when `me` wasn't there to read it.
	 */
	async react(
		me: string,
		channel: number,
		id: number,
		emoji: Reaction,
		on: boolean,
		since: number
	): Promise<ChatLine | undefined> {
		if ((this.line(channel, id)?.at ?? -1) < since) return undefined;
		if (on) {
			this.sql.exec(
				'INSERT OR IGNORE INTO reaction (line, who, emoji) VALUES (?, ?, ?)',
				id,
				me,
				emoji
			);
		} else {
			this.sql.exec('DELETE FROM reaction WHERE line = ? AND who = ? AND emoji = ?', id, me, emoji);
		}
		return this.line(channel, id);
	}

	/**
	 * Pins a line or unpins it; undefined when there is no such line, or it was sent before
	 * `since`, and `full` when its channel has `most` pinned already.
	 */
	async pin(
		channel: number,
		id: number,
		on: boolean,
		since: number,
		most: number
	): Promise<ChatLine | 'full' | undefined> {
		const line = this.line(channel, id);
		if (!line || line.at < since) return undefined;
		if (!!line.pinned === on) return line;
		if (on) {
			const { n } = this.sql
				.exec<{ n: number }>(
					'SELECT COUNT(*) AS n FROM pin JOIN line ON line.id = pin.line WHERE channel = ?',
					channel
				)
				.one();
			if (n >= most) return 'full';
			this.sql.exec('INSERT INTO pin (line) VALUES (?)', id);
		} else this.sql.exec('DELETE FROM pin WHERE line = ?', id);
		return this.line(channel, id);
	}

	/** Deletes the lines `where` holds for, with everything kept about them. */
	private dropLines(where: string, value: SqlStorageValue): void {
		for (const table of ['version', 'reaction', 'pin', 'card']) {
			this.sql.exec(
				`DELETE FROM ${table} WHERE line IN (SELECT id FROM line WHERE ${where})`,
				value
			);
		}
		this.sql.exec(`DELETE FROM line WHERE ${where}`, value);
	}

	/** What `me` wrote and reacted, for "Download my data". */
	async sentBy(me: string): Promise<{
		lines: (ChatLine & { channel: string; target?: string })[];
		reactions: { to: number; emoji: string }[];
	}> {
		const rows = this.sql
			.exec<Row & { channel: string; target: string | null }>(
				`SELECT line.id, sender, text, at, reply_to, COALESCE(channel.name, '') AS channel, target
				FROM line LEFT JOIN channel ON channel.id = line.channel
				LEFT JOIN card ON card.line = line.id WHERE sender = ? ORDER BY line.id`,
				me
			)
			.toArray();
		const lines = this.withDetails(rows).map(({ reactions, ...line }, i) => {
			void reactions;
			const { channel, target } = rows[i];
			return { ...line, channel, ...(target === null ? {} : { target }) };
		});
		const reactions = this.sql
			.exec<{ to: number; emoji: string }>(
				`SELECT line.at AS "to", emoji FROM reaction JOIN line ON line.id = reaction.line WHERE who = ?`,
				me
			)
			.toArray()
			.map(({ to, emoji }) => ({ to, emoji }));
		return { lines, reactions };
	}

	/** `id`'s account was deleted: everything they wrote goes. Returns who is left. */
	async forget(id: string): Promise<ChatMember[]> {
		this.dropLines('sender = ?', id);
		this.sql.exec('DELETE FROM reaction WHERE who = ?', id);
		const tables = ['seen', 'mute', 'knows_channels', 'notify', 'notified', 'member', 'ruler'];
		for (const table of tables) {
			this.sql.exec(`DELETE FROM ${table} WHERE id = ?`, id);
		}
		this.sql.exec('UPDATE member SET asked_by = NULL WHERE asked_by = ?', id);
		return (await this.info())?.members ?? [];
	}

	/** The chat goes, with everything in it. */
	async erase(): Promise<void> {
		await this.ctx.storage.deleteAlarm();
		await this.ctx.storage.deleteAll();
		this.createTables();
	}

	/** Lines go a year after they were sent (MESSAGE_TTL_MS), swept at most once a day. */
	override async alarm(): Promise<void> {
		const now = Date.now();
		this.dropLines('at <= ?', now - MESSAGE_TTL_MS);
		const oldest = this.sql.exec<{ at: number | null }>('SELECT MIN(at) AS at FROM line').one().at;
		if (oldest !== null) {
			await this.ctx.storage.setAlarm(Math.max(oldest + MESSAGE_TTL_MS, now + DAY_MS));
		}
	}
}
