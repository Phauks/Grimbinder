/** What an account wrote or made in the Workshop (worker/workshop.ts). */
import { omit } from '../src/lib/core/engine/reduce/shared.ts';
import type { BlockedWork } from '../src/lib/core/workshop/workshop-blocked.ts';
import { countedOf } from './workshop-achievements.ts';
import { creditsOf } from './workshop-credited.ts';
import type { WorkshopWritten } from './workshop-api.ts';
import { followedBy } from './workshop-follows.ts';
import { issuesBy } from './workshop-issues.ts';
import { reviewsBy } from './workshop-reviews.ts';

export function writtenBy(sql: SqlStorage, account: string): WorkshopWritten {
	return {
		reviews: reviewsBy(sql, account),
		issues: issuesBy(sql, account),
		credits: creditsOf(sql, account).map((credit) => omit(credit, 'hidden')),
		following: followedBy(sql, account),
		countedAchievements: countedOf(sql, account)
	};
}

/** The ids of what these accounts published for everyone, and of their reviews. */
export function madeBy(sql: SqlStorage, accounts: readonly string[]): BlockedWork {
	const ids = (query: string) =>
		accounts.flatMap((account) =>
			sql
				.exec<{ id: string }>(query, account)
				.toArray()
				.map(({ id }) => id)
		);
	return {
		items: ids('SELECT id FROM item WHERE author = ? AND listed = 1'),
		reviews: ids('SELECT id FROM review WHERE account = ?')
	};
}

export const itemIds = (sql: SqlStorage): string[] =>
	sql
		.exec<{ id: string }>('SELECT id FROM item')
		.toArray()
		.map(({ id }) => id);

export type NamedItem = { id: string; name: string; author: string };

export const namedItems = (sql: SqlStorage, ids: readonly string[]): NamedItem[] =>
	sql
		.exec<NamedItem>(
			'SELECT id, name, author FROM item WHERE id IN (SELECT value FROM json_each(?))',
			JSON.stringify(ids)
		)
		.toArray();
