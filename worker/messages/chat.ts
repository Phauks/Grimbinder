import { DurableObject } from 'cloudflare:workers';
import type { ChatCard, ChatEvent, ChatLine } from '../../src/lib/core/sync/chat-lines.ts';
import { TypingPace } from '../../src/lib/core/sync/chat-typing.ts';
import type { CardTarget } from '../../src/lib/core/protocol/messages/cards-protocol.ts';
import { CHAT_BURST, CHAT_WINDOW_MS, type Reaction } from '../../src/lib/core/sync/room-chat.ts';
import { MESSAGE_PUSH_AGAIN_MS } from '../../src/lib/core/sync/message-push.ts';
import {
	LINES_PER_PAGE,
	MESSAGE_TTL_MS,
	type ChatHeading,
	type ChatKind
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { CHAT_TABLES, withDetails, type Row } from './chat-details.ts';
import {
	asSeen,
	Comings,
	IN_SIGHT,
	NOT_EVENT,
	sightValues,
	WHOLE,
	type CameWith,
	type Sight
} from './comings.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ChatMember {
	id: string;
	/** `asked`: a friend asked them in and they haven't answered. */
	state: 'in' | 'asked';
	/** Who asked them. */
	by: string | null;
	/** When they were asked: they see lines from here on, and earlier ones only with `with`. */
	since: number;
	/** Set for someone who came in with earlier lines, or through another chat. */
	with?: CameWith;
}

/** What `member` sees of a chat with several people. */
export const sightOf = ({ since, with: came }: ChatMember): Sight => ({
	from: came?.earlier ?? since,
	asked: since,
	without: came?.leftOut ?? []
});

export interface Channel {
	id: number;
	/** Empty for none: the app then calls it by a name of its own. */
	name: string;
	/** The heading it is under. */
	heading?: number;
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
	/** A group's channels in order, 0 its first. Other chats have just that one. */
	channels: Channel[];
	headings: ChatHeading[];
	/** Empty for a group: its members are the group's own (worker/friends/group.ts). */
	members: ChatMember[];
}

/**
 * One chat between accounts (messages-protocol.ts), named by its id: who is in it, what they
 * wrote, and how far each has read. Who may call what is checked first, in messages.ts. A line
 * lives only here, so deleting it deletes it for everyone, and each goes a year after it was sent.
 */
export class AccountChatRoom extends DurableObject {
	private readonly sql: SqlStorage;
	private readonly comings: Comings;
	private readonly typingPace = new TypingPace();
	/** The names given lately, for the pace: a new one takes the line of the last with it. */
	private namings: { by: string; at: number }[] = [];

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.comings = new Comings(this.sql);
		this.createTables();
	}

	private createTables(): void {
		this.comings.createTables();
		this.sql.exec(CHAT_TABLES);
	}

	/**
	 * Opens the chat; one that is open already stays as it is. In one with several people, a line
	 * says who started it with whom. `shared`: the other chat that some were asked through.
	 */
	async start(
		kind: ChatKind,
		name: string,
		members: ChatMember[],
		shared?: { chat: string; ids: string[] }
	): Promise<void> {
		if (this.sql.exec('SELECT 1 FROM info').toArray().length) return;
		this.sql.exec('INSERT INTO info (id, kind, name) VALUES (1, ?, ?)', kind, name);
		this.ask(members);
		for (const id of shared?.ids ?? []) this.comings.share(id, shared!.chat);
		if (kind !== 'several') return;
		this.comings.tellOfHistory();
		const [by, ...who] = members;
		await this.happened(by.id, by.since, { kind: 'started', who: who.map(({ id }) => id) });
	}

	/** A line says that this happened, from `by`. */
	private async happened(
		by: string,
		now: number,
		event: ChatEvent,
		text = ''
	): Promise<ChatLine | undefined> {
		const id = await this.addLine(by, text, now, null, 0);
		this.comings.note(id, event);
		return this.line(0, id);
	}

	/** Puts people in, or asks them; someone in it or asked already stays as they are. */
	private ask(members: ChatMember[]): void {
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

	/**
	 * `by` asks more people in, with the lines that `sight` takes in when it is given. Returns the
	 * line that says so, which comes before any of them can join.
	 */
	async invite(
		by: string,
		ids: string[],
		now: number,
		sight?: Sight
	): Promise<ChatLine | undefined> {
		this.ask(ids.map((id) => ({ id, state: 'asked', by, since: now })));
		if (sight) for (const id of ids) this.comings.letSee(id, sight.from, sight.without);
		return this.happened(by, now, {
			kind: 'asked',
			who: ids,
			...(sight ? { history: true as const } : {})
		});
	}

	/** Who wrote the earlier lines that `id` was asked in with, or reacted to one. */
	async writersFor(id: string): Promise<string[]> {
		const member = this.member(id);
		if (member?.with?.earlier === undefined) return [];
		return this.sql
			.exec<{ who: string }>(
				`WITH before AS (SELECT id, sender FROM line WHERE at >= ? AND at < ? AND ${NOT_EVENT})
				SELECT sender AS who FROM before
				UNION SELECT who FROM reaction WHERE line IN (SELECT id FROM before)`,
				member.with.earlier,
				member.since
			)
			.toArray()
			.map(({ who }) => who);
	}

	/** Someone asked joins, without `leftOut`'s earlier lines. Undefined when they weren't asked. */
	async join(id: string, leftOut: string[], now: number): Promise<ChatLine | undefined> {
		const joined = this.sql.exec(
			"UPDATE member SET state = 'in' WHERE id = ? AND state = 'asked'",
			id
		).rowsWritten;
		if (!joined) return undefined;
		this.comings.leaveOut(id, leftOut);
		return this.happened(id, now, { kind: 'joined' });
	}

	/** A group's member comes into its chat; undefined when they are in it. */
	async comeIn(id: string, now: number): Promise<ChatLine | undefined> {
		if (this.member(id)) return undefined;
		this.ask([{ id, state: 'in', by: null, since: now }]);
		return this.happened(id, now, { kind: 'joined' });
	}

	/**
	 * The chat gets a name, or none; undefined when it has that one, and `slow` when `me` has just
	 * sent or changed too much.
	 */
	async rename(me: string, name: string, now: number): Promise<ChatLine | 'slow' | undefined> {
		const { name: before } = this.sql.exec<{ name: string }>('SELECT name FROM info').one();
		if (before === name) return undefined;
		if (this.tooFast(me, now)) return 'slow';
		// Only the newest name is said in the chat, so that a report of the name reaches all of it.
		this.dropNamings();
		this.namings = [
			...this.namings.filter(({ at }) => at > now - CHAT_WINDOW_MS),
			{ by: me, at: now }
		];
		this.sql.exec('UPDATE info SET name = ?', name);
		return this.happened(me, now, { kind: 'named' }, name);
	}

	/** An admin takes the chat's name down, with the lines that say it. Returns those lines. */
	async dropName(): Promise<string[]> {
		this.sql.exec("UPDATE info SET name = ''");
		return this.dropNamings();
	}

	/** Deletes the lines that say someone named the chat; returns their ids. */
	private dropNamings(): string[] {
		const lines = this.sql
			.exec<{ line: number }>("SELECT line FROM event WHERE kind = 'named'")
			.toArray()
			.map(({ line }) => line);
		for (const line of lines) this.dropLines('id = ?', line);
		return lines.map(String);
	}

	/**
	 * Someone leaves, or says no. What they wrote stays; what they muted or are notified of goes,
	 * and their yes to its members' questions. A line says that someone who was in it left; in a
	 * group's chat, only when one said that they joined.
	 */
	async leave(id: string, now: number): Promise<ChatLine | undefined> {
		const was = this.member(id);
		this.comings.left(id);
		for (const table of ['member', 'mute', 'notify', 'notified', 'ruler']) {
			this.sql.exec(`DELETE FROM ${table} WHERE id = ?`, id);
		}
		if (was?.state !== 'in') return undefined;
		const { kind } = this.sql.exec<{ kind: ChatKind }>('SELECT kind FROM info').one();
		if (kind === 'group' && !this.comings.saysJoined(id)) return undefined;
		return this.happened(id, now, { kind: 'left' });
	}

	private member(id: string): ChatMember | undefined {
		return this.members().find((member) => member.id === id);
	}

	private members(): ChatMember[] {
		const came = this.comings.all();
		return this.sql
			.exec<{ id: string; state: 'in' | 'asked'; asked_by: string | null; since: number }>(
				'SELECT id, state, asked_by, since FROM member ORDER BY since, rowid'
			)
			.toArray()
			.map(({ id, state, asked_by: by, since }) => {
				const how = came.get(id);
				return { id, state, by, since, ...(how ? { with: how } : {}) };
			});
	}

	async info(): Promise<ChatInfo | undefined> {
		const row = this.sql
			.exec<{ kind: ChatKind; name: string; off: number }>('SELECT kind, name, off FROM info')
			.toArray()[0];
		if (!row) return undefined;
		// A chat from before history could be shared says once that it can.
		if (row.kind === 'several' && this.comings.tellOfHistory()) {
			await this.happened('', Date.now(), { kind: 'history' });
		}
		return {
			kind: row.kind,
			name: row.name,
			off: row.off === 1,
			channels: this.channels(),
			headings: this.headings(),
			members: this.members()
		};
	}

	/** As the owner put them in order; those never placed come after, the oldest first. */
	private channels(): Channel[] {
		return this.sql
			.exec<{ id: number; name: string; heading: number | null }>(
				`SELECT every.id, every.name, placed.heading FROM (
					SELECT id, name FROM channel
					UNION ALL SELECT 0, '' WHERE NOT EXISTS (SELECT 1 FROM channel WHERE id = 0)
				) AS every LEFT JOIN placed ON placed.channel = every.id
				ORDER BY placed.position IS NULL, placed.position, every.id`
			)
			.toArray()
			.map(({ id, name, heading }) => ({ id, name, ...(heading === null ? {} : { heading }) }));
	}

	private headings(): ChatHeading[] {
		return this.sql
			.exec<{ id: number; name: string }>('SELECT id, name FROM heading ORDER BY position, id')
			.toArray();
	}

	/** Adds a heading after the others; false when there are `most` already. */
	async addHeading(name: string, most: number): Promise<boolean> {
		if (this.headings().length >= most) return false;
		this.sql.exec(
			`INSERT INTO heading (name, position)
			VALUES (?, (SELECT COALESCE(MAX(position), 0) + 1 FROM heading))`,
			name
		);
		return true;
	}

	async nameHeading(heading: number, name: string): Promise<void> {
		this.sql.exec('UPDATE heading SET name = ? WHERE id = ?', name, heading);
	}

	/** A heading goes; the channels under it stay, with none. */
	async deleteHeading(heading: number): Promise<void> {
		this.sql.exec('UPDATE placed SET heading = NULL WHERE heading = ?', heading);
		this.sql.exec('DELETE FROM heading WHERE id = ?', heading);
	}

	/** Puts channels and headings in the order, and under the headings, of `sections`. */
	async arrange(sections: { heading: number | null; channels: number[] }[]): Promise<void> {
		this.sql.exec('DELETE FROM placed');
		let position = 0;
		for (const { heading, channels } of sections) {
			position++;
			this.sql.exec('UPDATE heading SET position = ? WHERE id = ?', position, heading);
			for (const channel of channels) {
				this.sql.exec(
					'INSERT INTO placed (channel, heading, position) VALUES (?, ?, ?)',
					channel,
					heading,
					++position
				);
			}
		}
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
		this.sql.exec('DELETE FROM placed WHERE channel = ?', channel);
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
		return withDetails(this.sql, this.comings, rows);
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

	/** A message, not an event: what can be changed, reacted to, reported or deleted. */
	private message(channel: number, id: number, sight = WHOLE): ChatLine | undefined {
		const line = this.line(channel, id);
		if (!line || line.event) return undefined;
		const { from, asked, without } = sight;
		const seen = line.at >= asked || (line.at >= from && !without.includes(line.from));
		return seen ? line : undefined;
	}

	/**
	 * A channel's newest page of the lines in sight, oldest first; `before` a line, the page
	 * before it.
	 */
	async lines(
		channel: number,
		sight: Sight,
		before?: number
	): Promise<{ lines: ChatLine[]; more: boolean }> {
		const rows = this.sql
			.exec<Row>(
				`SELECT id, sender, text, at, reply_to FROM line
				WHERE channel = ? AND ${IN_SIGHT} AND id < ? ORDER BY id DESC LIMIT ?`,
				channel,
				...sightValues(sight),
				before ?? Number.MAX_SAFE_INTEGER,
				LINES_PER_PAGE + 1
			)
			.toArray();
		const more = rows.length > LINES_PER_PAGE;
		const lines = this.withDetails(rows.slice(0, LINES_PER_PAGE).reverse());
		return { lines: lines.map((line) => asSeen(line, sight)), more };
	}

	/** A channel's pinned lines in sight, oldest first. */
	async pins(channel: number, sight: Sight): Promise<ChatLine[]> {
		return this.withDetails(
			this.sql
				.exec<Row>(
					`SELECT id, sender, text, at, reply_to FROM line JOIN pin ON pin.line = line.id
					WHERE channel = ? AND ${IN_SIGHT} ORDER BY id`,
					channel,
					...sightValues(sight)
				)
				.toArray()
		).map((line) => asSeen(line, sight));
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
		sight: Sight,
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
		const channels = this.channels().map((channel): ChannelSummary => {
			const { id } = channel;
			this.sql.exec(
				'INSERT OR IGNORE INTO seen (id, channel, at) VALUES (?, ?, ?)',
				me,
				id,
				since - 1
			);
			if (muted.has(id)) return { ...channel, unread: 0, muted: true };
			const { n } = this.sql
				.exec<{ n: number }>(
					`SELECT COUNT(*) AS n FROM line WHERE channel = ? AND ${IN_SIGHT} AND ${NOT_EVENT}
					AND at > (SELECT at FROM seen WHERE id = ? AND channel = ?)
					AND sender != ? AND sender NOT IN (SELECT value FROM json_each(?))`,
					id,
					...sightValues(sight),
					me,
					id,
					me,
					out
				)
				.one();
			return { ...channel, unread: n, muted: false };
		});
		const heard = channels.filter((channel) => !channel.muted);
		const last = (heard.length ? heard : channels)
			.flatMap(({ id: channel }) =>
				this.sql
					.exec<Row>(
						`SELECT id, sender, text, at, reply_to FROM line
						WHERE channel = ? AND ${IN_SIGHT} AND ${NOT_EVENT}
						AND sender NOT IN (SELECT value FROM json_each(?))
						ORDER BY id DESC LIMIT 1`,
						channel,
						...sightValues(sight),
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
			...(last ? { last: asSeen(this.withDetails([last.row])[0], sight) } : {}),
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
		if (this.tooFast(me, now)) return undefined;
		const id = await this.addLine(me, text, now, replyTo ?? null, channel);
		if (card) {
			this.sql.exec(
				'INSERT INTO card (line, kind, target) VALUES (?, ?, ?)',
				id,
				card.kind,
				card.target
			);
		}
		await this.read(me, channel, now);
		return this.line(channel, id);
	}

	/** Whether `me` has just sent, or changed the chat, too many times. */
	private tooFast(me: string, now: number): boolean {
		const { n } = this.sql
			.exec<{ n: number }>(
				`SELECT COUNT(*) AS n FROM line WHERE at > ? AND sender = ? AND ${NOT_EVENT}`,
				now - CHAT_WINDOW_MS,
				me
			)
			.one();
		const named = this.namings.filter(({ by, at }) => by === me && at > now - CHAT_WINDOW_MS);
		return n + named.length >= CHAT_BURST;
	}

	private async addLine(
		from: string,
		text: string,
		now: number,
		replyTo: number | null,
		channel: number
	): Promise<number> {
		const { id } = this.sql
			.exec<{ id: number }>(
				`INSERT INTO line (sender, text, at, reply_to, channel) VALUES (?, ?, ?, ?, ?)
				RETURNING id`,
				from,
				text,
				now,
				replyTo,
				channel
			)
			.one();
		if ((await this.ctx.storage.getAlarm()) === null) {
			await this.ctx.storage.setAlarm(now + MESSAGE_TTL_MS);
		}
		return id;
	}

	/** Changes `me`'s own words, keeping what they said; undefined for anyone else's, and for a card. */
	async edit(
		me: string,
		channel: number,
		id: number,
		text: string,
		now: number
	): Promise<ChatLine | undefined> {
		const line = this.message(channel, id);
		if (line?.from !== me || line.card) return undefined;
		if (line.text === text) return line;
		this.sql.exec('INSERT INTO version (line, text, at) VALUES (?, ?, ?)', id, line.text, now);
		this.sql.exec('UPDATE line SET text = ? WHERE id = ?', text, id);
		return this.line(channel, id);
	}

	/** What a card in sight leads to. */
	async card(
		channel: number,
		id: number,
		sight: Sight
	): Promise<(CardTarget & { at: number }) | undefined> {
		return this.sql
			.exec<{ kind: ChatCard; target: string; at: number }>(
				`SELECT kind, target, at FROM card JOIN line ON line.id = card.line
				WHERE line.id = ? AND channel = ? AND ${IN_SIGHT}`,
				id,
				channel,
				...sightValues(sight)
			)
			.toArray()[0];
	}

	/** Who wrote a message in sight, and what it says. */
	async wrote(
		channel: number,
		id: number,
		sight: Sight
	): Promise<{ from: string; text: string } | undefined> {
		const line = this.message(channel, id, sight);
		return line && { from: line.from, text: line.text };
	}

	/** Deletes a line, `me`'s own unless they may delete `any`. False when there was none. */
	async deleteLine(me: string, channel: number, id: number, any: boolean): Promise<boolean> {
		const line = this.message(channel, id);
		if (!line || (line.from !== me && !any)) return false;
		this.dropLines('id = ?', id);
		return true;
	}

	/**
	 * Adds or takes back a reaction; undefined when there is no such message in sight.
	 */
	async react(
		me: string,
		channel: number,
		id: number,
		emoji: Reaction,
		on: boolean,
		sight: Sight
	): Promise<ChatLine | undefined> {
		if (!this.message(channel, id, sight)) return undefined;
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
	 * Pins a line or unpins it; undefined when there is no such message in sight, and `full` when its channel has `most` pinned already.
	 */
	async pin(
		channel: number,
		id: number,
		on: boolean,
		sight: Sight,
		most: number
	): Promise<ChatLine | 'full' | undefined> {
		const line = this.message(channel, id, sight);
		if (!line) return undefined;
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
		for (const table of ['version', 'reaction', 'pin', 'card', 'event', 'event_who']) {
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
		events: ReturnType<Comings['about']>;
	}> {
		const rows = this.sql
			.exec<Row & { channel: string; target: string | null }>(
				`SELECT line.id, sender, text, at, reply_to, COALESCE(channel.name, '') AS channel, target
				FROM line LEFT JOIN channel ON channel.id = line.channel
				LEFT JOIN card ON card.line = line.id
				WHERE sender = ? AND line.${NOT_EVENT} ORDER BY line.id`,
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
		return { lines, reactions, events: this.comings.about(me) };
	}

	/** `id`'s account was deleted: everything they wrote goes. Returns who is left. */
	async forget(id: string): Promise<ChatMember[]> {
		this.dropLines('sender = ?', id);
		for (const line of this.comings.forget(id)) this.dropLines('id = ?', line);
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
