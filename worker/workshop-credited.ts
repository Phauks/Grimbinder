/**
 * Whose account a credited name is (src/lib/core/workshop/credited-accounts.ts), by account id
 * with the username it had last. The id goes the moment someone declines or removes their link;
 * what stays is a hash of it with the item's own id, so the same item can't ask them again.
 */
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import type { CreditWork } from '../src/lib/core/data/credits.ts';
import {
	accountOf,
	type CreditAccount,
	type CreditAnswer,
	type CreditedAccount,
	type CreditRequest
} from '../src/lib/core/workshop/credited-accounts.ts';
import { foldName, type PartCredits } from '../src/lib/core/workshop/item-credits.ts';
import type { WorkshopKind } from '../src/lib/core/workshop/workshop.ts';
import { everyCredit, takeOff } from './workshop-credits.ts';
import type { ItemRow } from './workshop-item.ts';
import type { Named } from './workshop-people.ts';

/** Its tables. `made_name` is their username when they were credited. */
export const CREDITED_TABLES = `
	CREATE TABLE IF NOT EXISTS credited (
		item TEXT NOT NULL,
		name_key TEXT NOT NULL,
		name TEXT NOT NULL,
		account TEXT NOT NULL,
		user_name TEXT NOT NULL,
		made_name TEXT NOT NULL,
		accepted INTEGER NOT NULL DEFAULT 0,
		at INTEGER NOT NULL,
		PRIMARY KEY (item, name_key)
	);
	CREATE INDEX IF NOT EXISTS credited_account ON credited (account);
	CREATE TABLE IF NOT EXISTS credit_refused (
		item TEXT NOT NULL,
		who TEXT NOT NULL,
		PRIMARY KEY (item, who)
	);
`;

/** A credited name with the account its username belongs to, as the routes looked it up. */
export interface FoundAccount extends CreditAccount {
	account: string;
}

const refusal = (item: string, account: string) => sha256Hex(`${item}:${account}`);

/** The accounts on an item's credits: those who accepted, or `all` of them. */
export function creditedOn(sql: SqlStorage, item: string, all: boolean): CreditedAccount[] {
	return sql
		.exec<{ name: string; user_name: string; accepted: number }>(
			`SELECT name, user_name, accepted FROM credited
				WHERE item = ? AND (? OR accepted = 1) ORDER BY at, rowid`,
			item,
			all ? 1 : 0
		)
		.toArray()
		.map(({ name, user_name, accepted }) => ({ name, user: user_name, accepted: accepted === 1 }));
}

/** Whether `account` accepted being credited on an item. */
export function isCredited(sql: SqlStorage, item: string, account: string): boolean {
	return (
		sql
			.exec('SELECT 1 FROM credited WHERE item = ? AND account = ? AND accepted = 1', item, account)
			.toArray().length > 0
	);
}

/** The first of `found` who said no to this item before, which reads as not found. */
export async function whoRefused(
	sql: SqlStorage,
	item: string,
	found: readonly FoundAccount[]
): Promise<string | undefined> {
	for (const { account, user } of found) {
		const who = await refusal(item, account);
		if (
			sql.exec('SELECT 1 FROM credit_refused WHERE item = ? AND who = ?', item, who).toArray()
				.length
		)
			return user;
	}
	return undefined;
}

/** Accounts whose name no version credits any more are let go of. */
export function pruneCredited(sql: SqlStorage, row: ItemRow): void {
	const named = new Set(
		everyCredit(sql, row).flatMap(({ people }) => people.map(({ name }) => foldName(name)))
	);
	for (const { name } of creditedOn(sql, row.id, true)) {
		if (!named.has(foldName(name))) forgetName(sql, row.id, name);
	}
}

/** An admin or the person took `name` off the item's credits. */
export function forgetName(sql: SqlStorage, item: string, name: string): void {
	sql.exec('DELETE FROM credited WHERE item = ? AND name_key = ?', item, foldName(name));
}

/**
 * Keeps what a new version says of its credits' accounts: `sent` is all of them, `found` the ones
 * new to it. Someone new is asked, unless they publish it themselves.
 */
export function keepCredited(
	sql: SqlStorage,
	item: string,
	credits: readonly PartCredits[],
	sent: readonly CreditAccount[],
	found: readonly FoundAccount[],
	by: string,
	now: number
): void {
	for (const { name } of credits.flatMap(({ people }) => people)) {
		if (!accountOf(sent, name)) forgetName(sql, item, name);
	}
	for (const { name, user, account } of found) {
		sql.exec(
			`INSERT OR REPLACE INTO credited
				(item, name_key, name, account, user_name, made_name, accepted, at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			item,
			foldName(name),
			name,
			account,
			user,
			user,
			account === by ? 1 : 0,
			now
		);
	}
}

/** What `credits` say the ones called one of `names` did, each kind of work once. */
function worksOf(credits: readonly PartCredits[], names: ReadonlySet<string>): CreditWork[] {
	const did = credits
		.flatMap(({ people }) => people)
		.filter(({ name }) => names.has(foldName(name)))
		.map(({ work }) => work);
	return [...new Set(did)];
}

/** What an account is credited for, on every item: what the person's own copy of their data lists. */
export interface CreditOnAccount {
	id: string;
	item: string;
	kind: WorkshopKind;
	/** The name it is credited under. */
	as: string;
	works: CreditWork[];
	/** Whose item it is. */
	from: string;
	accepted: boolean;
	at: number;
}

export function creditsOf(
	sql: SqlStorage,
	account: string
): (CreditOnAccount & { hidden: boolean })[] {
	return sql
		.exec<{ item: string; name: string; accepted: number; at: number }>(
			'SELECT item, name, accepted, at FROM credited WHERE account = ? ORDER BY at DESC',
			account
		)
		.toArray()
		.flatMap(({ item, name, accepted, at }) => {
			const row = sql.exec<ItemRow>('SELECT * FROM item WHERE id = ?', item).toArray()[0];
			if (!row) return [];
			return [
				{
					id: item,
					item: row.name,
					kind: row.kind as WorkshopKind,
					as: name,
					works: worksOf(everyCredit(sql, row), new Set([foldName(name)])),
					from: row.author_name,
					accepted: accepted === 1,
					at,
					hidden: row.hidden === 1
				}
			];
		});
}

/** The items that credit the account and wait for its answer, each once. */
export function creditRequests(sql: SqlStorage, account: string): CreditRequest[] {
	const waiting = creditsOf(sql, account).filter(({ accepted, hidden }) => !accepted && !hidden);
	return waiting
		.filter(({ id }, i) => waiting.findIndex((other) => other.id === id) === i)
		.map(({ id, item, kind, as, from }) => ({
			from,
			credit: {
				id,
				name: item,
				kind,
				as,
				works: [...new Set(waiting.filter((other) => other.id === id).flatMap((o) => o.works))]
			}
		}));
}

/** The account's answer for its credits on an item; false when it has none there. */
export async function answerCredit(
	sql: SqlStorage,
	row: ItemRow,
	account: string,
	answer: CreditAnswer
): Promise<boolean> {
	const names = sql
		.exec<{ name: string }>(
			'SELECT name FROM credited WHERE item = ? AND account = ?',
			row.id,
			account
		)
		.toArray();
	if (!names.length) return false;
	if (answer.accept) {
		sql.exec('UPDATE credited SET accepted = 1 WHERE item = ? AND account = ?', row.id, account);
		return true;
	}
	const who = await refusal(row.id, account);
	sql.exec('DELETE FROM credited WHERE item = ? AND account = ?', row.id, account);
	sql.exec('INSERT OR IGNORE INTO credit_refused (item, who) VALUES (?, ?)', row.id, who);
	if (answer.takeOff) for (const { name } of names) takeOff(sql, row.id, name, true);
	return true;
}

/** Keeps an account's username right on its credits. */
export function renameCredited(sql: SqlStorage, { account, name }: Named): void {
	sql.exec(
		'UPDATE credited SET user_name = ? WHERE account = ? AND user_name <> ?',
		name,
		account,
		name
	);
}

/**
 * A deleted account is on no credit. The name its author typed stays, unless it is the username,
 * now or when it was credited: then the credit goes too.
 */
export function forgetCredited(sql: SqlStorage, account: string): void {
	const gone = sql
		.exec<{ item: string; name: string; user_name: string; made_name: string }>(
			'SELECT item, name, user_name, made_name FROM credited WHERE account = ?',
			account
		)
		.toArray();
	for (const { item, name, user_name, made_name } of gone) {
		if ([user_name, made_name].some((user) => foldName(user) === foldName(name))) {
			takeOff(sql, item, name, false);
		}
	}
	sql.exec('DELETE FROM credited WHERE account = ?', account);
}

/** An item taken down. */
export function clearCredited(sql: SqlStorage, item: string): void {
	sql.exec('DELETE FROM credited WHERE item = ?', item);
	sql.exec('DELETE FROM credit_refused WHERE item = ?', item);
}
