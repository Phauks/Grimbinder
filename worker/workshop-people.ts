/**
 * Who works on what, in the Workshop object's own storage
 * (src/lib/core/workshop/workshop-people.ts): collaborators on an item and members of a team
 * account, each by account id with the username they had last, and whether they accepted.
 */
import {
	MAX_PEOPLE,
	type PeopleRefusal,
	type WorkshopPerson
} from '../src/lib/core/workshop/workshop-people.ts';

/** Its table, made with the object's others. `from_name` is who invited them. */
export const PEOPLE_TABLE = `
	CREATE TABLE IF NOT EXISTS person (
		place TEXT NOT NULL,
		account TEXT NOT NULL,
		name TEXT NOT NULL,
		from_name TEXT NOT NULL,
		accepted INTEGER NOT NULL DEFAULT 0,
		at INTEGER NOT NULL,
		PRIMARY KEY (place, account)
	);
	CREATE INDEX IF NOT EXISTS person_account ON person (account);
`;

/** Where people are: on one item, or on the team of an account. */
export type Place = `item:${string}` | `team:${string}`;
export const itemPlace = (id: string): Place => `item:${id}`;
export const teamPlace = (account: string): Place => `team:${account}`;

/** An account and its username, as the routes looked it up. */
export interface Named {
	account: string;
	name: string;
}

/** Whether `account` accepted being at `place`. */
export function worksAt(sql: SqlStorage, place: Place, account: string): boolean {
	return (
		sql
			.exec('SELECT 1 FROM person WHERE place = ? AND account = ? AND accepted = 1', place, account)
			.toArray().length > 0
	);
}

/** Who is at `place`, in the order they came; those still invited only when asked for. */
export function peopleAt(sql: SqlStorage, place: Place, invited: boolean): WorkshopPerson[] {
	return sql
		.exec<{ name: string; accepted: number }>(
			'SELECT name, accepted FROM person WHERE place = ? AND accepted >= ? ORDER BY at, rowid',
			place,
			invited ? 0 : 1
		)
		.toArray()
		.map(({ name, accepted }) => ({ name, accepted: accepted === 1 }));
}

/** The account that accepted being at `place` under `name`. */
export function personAt(sql: SqlStorage, place: Place, name: string): Named | undefined {
	return sql
		.exec<{ account: string; name: string }>(
			`SELECT account, name FROM person
				WHERE place = ? AND name = ? COLLATE NOCASE AND accepted = 1`,
			place,
			name
		)
		.toArray()[0];
}

/** Invites someone; why not, or undefined once done. */
export function invite(
	sql: SqlStorage,
	place: Place,
	who: Named,
	from: string,
	now: number
): PeopleRefusal | undefined {
	const there = sql
		.exec<{ account: string }>('SELECT account FROM person WHERE place = ?', place)
		.toArray();
	if (there.some((person) => person.account === who.account)) return 'already';
	if (there.length >= MAX_PEOPLE) return 'full';
	sql.exec(
		'INSERT INTO person (place, account, name, from_name, at) VALUES (?, ?, ?, ?, ?)',
		place,
		who.account,
		who.name,
		from,
		now
	);
	return undefined;
}

/** Puts someone at `place` who needs no asking: an item's owner once it is handed over. */
export function place(sql: SqlStorage, at: Place, who: Named, now: number): void {
	sql.exec(
		`INSERT OR REPLACE INTO person (place, account, name, from_name, accepted, at)
			VALUES (?, ?, ?, ?, 1, ?)`,
		at,
		who.account,
		who.name,
		who.name,
		now
	);
}

/** Takes the one called `name` off, invited or accepted. */
export function removeNamed(sql: SqlStorage, place: Place, name: string): boolean {
	return (
		sql.exec('DELETE FROM person WHERE place = ? AND name = ? COLLATE NOCASE', place, name)
			.rowsWritten > 0
	);
}

/** Someone's own answer: yes accepts, no declines or leaves. False when they weren't asked. */
export function answerAt(sql: SqlStorage, place: Place, account: string, accept: boolean): boolean {
	const change = accept
		? 'UPDATE person SET accepted = 1 WHERE place = ? AND account = ?'
		: 'DELETE FROM person WHERE place = ? AND account = ?';
	return sql.exec(change, place, account).rowsWritten > 0;
}

/**
 * The teams `account` accepted, or is invited to. A team is named by who invited, which is the
 * team itself: only it invites.
 */
export function teamsOf(sql: SqlStorage, account: string, accepted = true): Named[] {
	return sql
		.exec<{ place: string; from_name: string }>(
			`SELECT place, from_name FROM person
				WHERE account = ? AND accepted = ? AND place LIKE 'team:%' ORDER BY from_name`,
			account,
			accepted ? 1 : 0
		)
		.toArray()
		.map((row) => ({ account: row.place.slice('team:'.length), name: row.from_name }));
}

/** Keeps an account's name right everywhere after a change of username. */
export function renamePerson(sql: SqlStorage, { account, name }: Named): void {
	sql.exec('UPDATE person SET name = ? WHERE account = ? AND name <> ?', name, account, name);
	sql.exec(
		'UPDATE person SET from_name = ? WHERE place = ? AND from_name <> ?',
		name,
		teamPlace(account),
		name
	);
}

/** An item taken down, or an account deleted: nobody is there any more. */
export function clearPlace(sql: SqlStorage, place: Place): void {
	sql.exec('DELETE FROM person WHERE place = ?', place);
}

/** A deleted account is nowhere, and its team is gone. */
export function forgetPerson(sql: SqlStorage, account: string): void {
	sql.exec('DELETE FROM person WHERE account = ?', account);
	clearPlace(sql, teamPlace(account));
}
