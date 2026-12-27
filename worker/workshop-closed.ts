/**
 * What an account did in the Workshop, when an admin closes it, opens it again or it is deleted
 * (core/protocol/account/closing.ts). Its items' files and numbers stay where they are: they are
 * only found through the item.
 */
import { bringBack, dropAside, setAside } from './set-aside.ts';
import { stopCounting } from './workshop-achievements.ts';
import { forgetCredited } from './workshop-credited.ts';
import { forgetFavourites } from './workshop-daily.ts';
import { forgetFollows } from './workshop-follows.ts';
import { forgetIssues } from './workshop-issues.ts';
import { forgetPerson, teamPlace } from './workshop-people.ts';

/** Its items, reviews, issues, replies, credits, teams and follows go, until they are brought back. */
export function setWorkAside(sql: SqlStorage, account: string): void {
	setAside(sql, account, 'item', 'author = ?', account);
	setAside(sql, account, 'review', 'account = ?', account);
	setAside(
		sql,
		account,
		'reply',
		`account = ? OR EXISTS (SELECT 1 FROM issue
			WHERE issue.item = reply.item AND issue.n = reply.issue AND issue.account = ?)`,
		account,
		account
	);
	setAside(sql, account, 'issue', 'account = ?', account);
	setAside(sql, account, 'credited', 'account = ?', account);
	setAside(sql, account, 'person', 'account = ? OR place = ?', account, teamPlace(account));
	setAside(sql, account, 'follow', 'account = ? OR creator = ?', account, account);
}

export function bringWorkBack(sql: SqlStorage, account: string): void {
	bringBack(sql, account);
	// Some of it was on items deleted since. Another closed account's still count as there.
	const there = `SELECT id FROM item UNION
		SELECT json_extract(held, '$.id') FROM set_aside WHERE place = 'item'`;
	for (const table of ['review', 'reply', 'issue', 'credited'])
		sql.exec(`DELETE FROM ${table} WHERE item NOT IN (${there})`);
	sql.exec(`DELETE FROM person WHERE place LIKE 'item:%' AND substr(place, 6) NOT IN (${there})`);
}

/** A deleted account, once its items are gone: nothing it did stays, and it works on nothing. */
export function forgetWork(sql: SqlStorage, account: string): void {
	dropAside(sql, account);
	forgetFavourites(sql, account);
	sql.exec('DELETE FROM review WHERE account = ?', account);
	forgetIssues(sql, account);
	forgetFollows(sql, account);
	stopCounting(sql, account);
	forgetPerson(sql, account);
	forgetCredited(sql, account);
}
