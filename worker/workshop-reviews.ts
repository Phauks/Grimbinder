/**
 * Reviews in the Workshop object's own storage (src/lib/core/workshop/workshop-reviews.ts): one
 * per account and item, kept by account id with the username it was written under.
 */
import {
	REVIEWS_SHOWN,
	type WorkshopReview,
	type WorkshopReviewRequest,
	type WorkshopReviews
} from '../src/lib/core/workshop/workshop-reviews.ts';

/** Its table, made with the object's others. */
export const REVIEW_TABLE = `
	CREATE TABLE IF NOT EXISTS review (
		id TEXT PRIMARY KEY,
		item TEXT NOT NULL,
		account TEXT NOT NULL,
		author_name TEXT NOT NULL,
		recommend INTEGER NOT NULL,
		text TEXT NOT NULL,
		version INTEGER NOT NULL,
		at INTEGER NOT NULL,
		edited INTEGER NOT NULL DEFAULT 0,
		UNIQUE (item, account)
	);
	CREATE INDEX IF NOT EXISTS review_account ON review (account);
`;

interface ReviewRow extends Record<string, SqlStorageValue> {
	id: string;
	account: string;
	author_name: string;
	recommend: number;
	text: string;
	version: number;
	at: number;
	edited: number;
}

/** What anyone may see of a review: never the account that wrote it. */
function toReview(row: ReviewRow): WorkshopReview {
	return {
		id: row.id,
		author: row.author_name,
		recommend: row.recommend === 1,
		text: row.text,
		version: row.version,
		at: row.at,
		edited: row.edited === 1
	};
}

/** An item's reviews for its page, `account`'s own apart from the rest. */
export function reviewsOf(sql: SqlStorage, item: string, account?: string): WorkshopReviews {
	const { count, recommended } = sql
		.exec<{ count: number; recommended: number | null }>(
			'SELECT COUNT(*) AS count, SUM(recommend) AS recommended FROM review WHERE item = ?',
			item
		)
		.one();
	const mine =
		account === undefined
			? undefined
			: sql
					.exec<ReviewRow>('SELECT * FROM review WHERE item = ? AND account = ?', item, account)
					.toArray()[0];
	const list = sql
		.exec<ReviewRow>(
			'SELECT * FROM review WHERE item = ? AND account <> ? ORDER BY at DESC LIMIT ?',
			item,
			account ?? '',
			REVIEWS_SHOWN
		)
		.toArray()
		.map(toReview);
	return { count, recommended: recommended ?? 0, ...(mine ? { mine: toReview(mine) } : {}), list };
}

/** Writes an account's review of an item, or changes the one it has. */
export function writeReview(
	sql: SqlStorage,
	item: string,
	account: string,
	authorName: string,
	review: WorkshopReviewRequest,
	now: number
): void {
	sql.exec(
		`INSERT INTO review (id, item, account, author_name, recommend, text, version, at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT (item, account) DO UPDATE SET author_name = excluded.author_name,
				recommend = excluded.recommend, text = excluded.text, version = excluded.version,
				at = excluded.at, edited = 1`,
		crypto.randomUUID(),
		item,
		account,
		authorName,
		review.recommend ? 1 : 0,
		review.text,
		review.version,
		now
	);
}

/** Deletes one review: its writer's own, or any for an admin; false when there is none to delete. */
export function deleteReview(
	sql: SqlStorage,
	item: string,
	id: string,
	account: string,
	admin: boolean
): boolean {
	return (
		sql.exec(
			'DELETE FROM review WHERE id = ? AND item = ? AND (account = ? OR ?)',
			id,
			item,
			account,
			admin ? 1 : 0
		).rowsWritten > 0
	);
}

/** Every review an account wrote, for its own copy of its data. */
export function reviewsBy(sql: SqlStorage, account: string): (WorkshopReview & { item: string })[] {
	return sql
		.exec<ReviewRow & { item: string }>(
			'SELECT * FROM review WHERE account = ? ORDER BY at',
			account
		)
		.toArray()
		.map((row) => ({ item: row.item, ...toReview(row) }));
}
