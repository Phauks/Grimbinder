/** One chat as an account's list shows it: what is newest, and what it hasn't read (chat.ts). */
import type { ChatLine } from '../../src/lib/core/sync/chat-lines.ts';
import { withDetails, type Row } from './chat-details.ts';
import { asSeen, IN_SIGHT, NOT_EVENT, sightValues, type Comings, type Sight } from './comings.ts';
import type { Channel, Layout } from './layout.ts';
import type { Thread, Threads } from './threads.ts';

/** A channel as one account's list shows it. */
export interface ChannelSummary extends Channel {
	unread: number;
	muted: boolean;
}

/** A thread as one account's list shows it: muted with its channel. */
export interface ThreadSummary extends Thread {
	unread: number;
	muted: boolean;
}

export interface ChatSummary {
	last?: ChatLine;
	lastIn: number;
	channels: ChannelSummary[];
	threads: ThreadSummary[];
	knowsChannels: boolean;
	notify: boolean;
}

/** What a chat keeps: its tables, and what reads some of them. */
interface Kept {
	sql: SqlStorage;
	comings: Comings;
	layout: Layout;
	threads: Threads;
}

/**
 * The chat as `me`'s list shows it, leaving out `hidden`'s lines: its newest line and which
 * channel that is in, and what is unread in each. In a channel they never opened, lines count
 * as unread from `since` on. A muted channel counts nothing, and its newest line shows only
 * when every channel is muted.
 */
export function summaryFor(
	{ sql, comings, layout, threads: threadsOf }: Kept,
	me: string,
	hidden: string[],
	sight: Sight,
	since: number
): ChatSummary {
	// The ids as one JSON value: a statement takes only so many bound values.
	const out = JSON.stringify(hidden);
	const muted = new Set(
		sql
			.exec<{ channel: number }>('SELECT channel FROM mute WHERE id = ?', me)
			.toArray()
			.map(({ channel }) => channel)
	);
	const unreadIn = (channel: number) =>
		sql
			.exec<{ n: number }>(
				`SELECT COUNT(*) AS n FROM line WHERE channel = ? AND ${IN_SIGHT} AND ${NOT_EVENT}
				AND at > COALESCE((SELECT at FROM seen WHERE id = ? AND channel = ?), ?)
				AND sender != ? AND sender NOT IN (SELECT value FROM json_each(?))`,
				channel,
				...sightValues(sight),
				me,
				channel,
				since - 1,
				me,
				out
			)
			.one().n;
	const channels = layout.channels().map((channel): ChannelSummary => {
		const { id } = channel;
		sql.exec('INSERT OR IGNORE INTO seen (id, channel, at) VALUES (?, ?, ?)', me, id, since - 1);
		if (muted.has(id)) return { ...channel, unread: 0, muted: true };
		return { ...channel, unread: unreadIn(id), muted: false };
	});
	const threads = threadsOf.recent(hidden, Date.now()).map((thread): ThreadSummary => {
		if (muted.has(thread.on)) return { ...thread, unread: 0, muted: true };
		return { ...thread, unread: unreadIn(-thread.root), muted: false };
	});
	const all = [...channels, ...threads.map(({ root, muted }) => ({ id: -root, muted }))];
	const heard = all.filter((channel) => !channel.muted);
	const last = (heard.length ? heard : all)
		.flatMap(({ id: channel }) =>
			sql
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
		...(last ? { last: asSeen(withDetails(sql, comings, [last.row])[0], sight) } : {}),
		lastIn: last?.channel ?? 0,
		channels,
		threads,
		knowsChannels: sql.exec('SELECT 1 FROM knows_channels WHERE id = ?', me).toArray().length > 0,
		notify: sql.exec('SELECT 1 FROM notify WHERE id = ?', me).toArray().length > 0
	};
}
