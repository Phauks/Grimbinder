import {
	MAX_LISTED_THREADS,
	THREAD_LISTED_MS,
	threadName
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { NOT_EVENT } from './comings.ts';

/** A thread as the list shows it. */
export interface Thread {
	/** The message it is on. */
	root: number;
	/** The channel that message is in. */
	on: number;
	/** That message's words; empty once it is deleted, or when it is someone's in `hidden`. */
	name: string;
}

/**
 * The threads on messages in a group's chat, in the chat's own tables (CHAT_TABLES). What is
 * written in one is kept as lines of a channel with the message's number, below zero, so all that
 * holds for a line in a channel holds there. A thread is there from its first message until its
 * last is deleted, with or without the message it is on.
 */
export class Threads {
	private readonly sql: SqlStorage;

	constructor(sql: SqlStorage) {
		this.sql = sql;
	}

	/** The channel of the message that a thread is on, or could be; undefined for no such message. */
	on(root: number): number | undefined {
		return this.sql
			.exec<{ channel: number }>(
				`SELECT channel FROM thread WHERE root = ?1
				UNION SELECT channel FROM line WHERE id = ?1 AND channel >= 0 AND ${NOT_EVENT}`,
				root
			)
			.toArray()[0]?.channel;
	}

	/** Something is written in the thread on `root`. */
	written(root: number, on: number, now: number): void {
		this.sql.exec(
			`INSERT INTO thread (root, channel, at) VALUES (?, ?, ?)
			ON CONFLICT (root) DO UPDATE SET at = excluded.at`,
			root,
			on,
			now
		);
	}

	/** Those that people not in `hidden` wrote in lately, the newest first. */
	recent(hidden: readonly string[], now: number): Thread[] {
		return this.sql
			.exec<{ root: number; channel: number; text: string | null; sender: string | null }>(
				`SELECT thread.root, thread.channel, line.text, line.sender FROM thread
				LEFT JOIN line ON line.id = thread.root
				WHERE thread.at > ? AND EXISTS (SELECT 1 FROM line WHERE channel = -thread.root
					AND sender NOT IN (SELECT value FROM json_each(?)))
				ORDER BY thread.at DESC, thread.root DESC LIMIT ?`,
				now - THREAD_LISTED_MS,
				JSON.stringify(hidden),
				MAX_LISTED_THREADS
			)
			.toArray()
			.map(({ root, channel, text, sender }) => ({
				root,
				on: channel,
				name: text === null || hidden.includes(sender ?? '') ? '' : threadName(text)
			}));
	}

	/** The messages in `channel` that have a thread. */
	in(channel: number): number[] {
		return this.sql
			.exec<{ root: number }>('SELECT root FROM thread WHERE channel = ?', channel)
			.toArray()
			.map(({ root }) => root);
	}

	/** Forgets the threads with nothing left in them; returns their messages. */
	sweep(): number[] {
		return this.sql
			.exec<{ root: number }>(
				`DELETE FROM thread WHERE NOT EXISTS (SELECT 1 FROM line WHERE channel = -thread.root)
				RETURNING root`
			)
			.toArray()
			.map(({ root }) => root);
	}
}
