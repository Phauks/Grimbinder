/** What an account wrote or made in the Workshop (worker/workshop.ts). */
import type { BlockedWork } from '../src/lib/core/workshop/workshop-blocked.ts';
import { countedOf } from './workshop-achievements.ts';
import type { WorkshopWritten } from './workshop-api.ts';
import { followedBy } from './workshop-follows.ts';
import { issuesBy } from './workshop-issues.ts';
import { reviewsBy } from './workshop-reviews.ts';

export function writtenBy(sql: SqlStorage, account: string): WorkshopWritten {
	return {
		reviews: reviewsBy(sql, account),
		issues: issuesBy(sql, account),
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
