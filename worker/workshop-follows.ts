/**
 * Who follows which creators (src/lib/core/workshop/workshop-follows.ts), a table of the
 * Workshop object (worker/workshop.ts). A creator is never told who follows them, or how many
 * do; a nightly copy leaves this out.
 */
import {
	FOLLOWED_NEW_MS,
	MAX_FOLLOWED_ITEMS,
	MAX_FOLLOWS
} from '../src/lib/core/workshop/workshop-follows.ts';
import type { WorkshopItem } from '../src/lib/core/workshop/workshop.ts';
import { type ItemRow, toItem } from './workshop-item.ts';
import type { Named } from './workshop-people.ts';

export const FOLLOW_TABLE = `
	CREATE TABLE IF NOT EXISTS follow (
		account TEXT NOT NULL,
		creator TEXT NOT NULL,
		creator_name TEXT NOT NULL,
		PRIMARY KEY (account, creator)
	);
	CREATE INDEX IF NOT EXISTS follow_creator ON follow (creator);
`;

export function isFollowing(sql: SqlStorage, account: string, creator: string): boolean {
	return (
		sql.exec('SELECT 1 FROM follow WHERE account = ? AND creator = ?', account, creator).toArray()
			.length > 0
	);
}

/** Follows a creator, or stops; false when the account follows as many as it may. */
export function setFollow(sql: SqlStorage, account: string, creator: Named, on: boolean): boolean {
	if (!on) {
		sql.exec('DELETE FROM follow WHERE account = ? AND creator = ?', account, creator.account);
		return true;
	}
	if (
		!isFollowing(sql, account, creator.account) &&
		followedBy(sql, account).length >= MAX_FOLLOWS
	) {
		return false;
	}
	sql.exec(
		'INSERT OR REPLACE INTO follow (account, creator, creator_name) VALUES (?, ?, ?)',
		account,
		creator.account,
		creator.name
	);
	return true;
}

/** The creators an account follows, by the username each had then. */
export function followedBy(sql: SqlStorage, account: string): string[] {
	return sql
		.exec<{ name: string }>(
			'SELECT creator_name AS name FROM follow WHERE account = ? ORDER BY creator_name',
			account
		)
		.toArray()
		.map(({ name }) => name);
}

/** What those creators published for everyone lately, newest first. */
export function newFromFollowed(sql: SqlStorage, account: string, now: number): WorkshopItem[] {
	return sql
		.exec<ItemRow>(
			`SELECT item.* FROM item JOIN follow ON follow.creator = item.author
				WHERE follow.account = ? AND item.listed = 1 AND item.hidden = 0 AND item.published > ?
				ORDER BY item.published DESC LIMIT ?`,
			account,
			now - FOLLOWED_NEW_MS,
			MAX_FOLLOWED_ITEMS
		)
		.toArray()
		.map(toItem);
}

/** A deleted account follows nobody, and nobody follows it. */
export function forgetFollows(sql: SqlStorage, account: string): void {
	sql.exec('DELETE FROM follow WHERE account = ?1 OR creator = ?1', account);
}
