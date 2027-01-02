/**
 * Who works on what, in the Workshop object's own storage
 * (src/lib/core/workshop/workshop-people.ts): collaborators on an item and members of a team
 * account, each by account id with the username they had last, and whether they accepted.
 */
import {
	type InvitationAnswer,
	managesItem,
	MAX_PEOPLE,
	type PeopleChange,
	type PeopleRefusal,
	type PeopleResult,
	type WorkshopPerson,
	type WorkshopRole
} from '../src/lib/core/workshop/workshop-people.ts';
import type { WorkshopKind } from '../src/lib/core/workshop/workshop.ts';
import type { WorksOn } from './workshop-api.ts';
import { newestOf } from './workshop-versions.ts';
import type { ShareRole } from '../src/lib/core/workshop/workshop-share.ts';

/** Its table, made with the object's others. `from_name` is who invited them. */
export const PEOPLE_TABLE = `
	CREATE TABLE IF NOT EXISTS person (
		place TEXT NOT NULL,
		account TEXT NOT NULL,
		name TEXT NOT NULL,
		from_name TEXT NOT NULL,
		accepted INTEGER NOT NULL DEFAULT 0,
		role TEXT NOT NULL DEFAULT 'collaborator',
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

/** Whether `account` accepted working at `place`. */
export function worksAt(sql: SqlStorage, place: Place, account: string): boolean {
	return (
		sql
			.exec(
				`SELECT 1 FROM person
					WHERE place = ? AND account = ? AND accepted = 1 AND role = 'collaborator'`,
				place,
				account
			)
			.toArray().length > 0
	);
}

/** What `account` was added to `place` as, accepted or not. */
export function addedAs(sql: SqlStorage, place: Place, account: string): ShareRole | undefined {
	return sql
		.exec<{ role: ShareRole }>(
			'SELECT role FROM person WHERE place = ? AND account = ?',
			place,
			account
		)
		.toArray()[0]?.role;
}

/**
 * Who is at `place`, in the order they came: the collaborators who accepted, or `all` of them,
 * with those still invited and those who only download or test.
 */
export function peopleAt(sql: SqlStorage, place: Place, all: boolean): WorkshopPerson[] {
	return sql
		.exec<{ name: string; accepted: number; role: ShareRole }>(
			`SELECT name, accepted, role FROM person
				WHERE place = ? AND (? OR (accepted = 1 AND role = 'collaborator')) ORDER BY at, rowid`,
			place,
			all ? 1 : 0
		)
		.toArray()
		.map(({ name, accepted, role }) => ({ name, accepted: accepted === 1, role }));
}

/** What `account` is to an item; undefined for anyone who doesn't work on it. */
export function roleOf(
	sql: SqlStorage,
	{ id, author }: { id: string; author: string },
	account: string | undefined
): WorkshopRole | undefined {
	if (account === undefined) return undefined;
	if (author === account) return 'owner';
	if (worksAt(sql, teamPlace(author), account)) return 'member';
	return worksAt(sql, itemPlace(id), account) ? 'collaborator' : undefined;
}

/** Whether more people than its author work on an item. */
export const isShared = (sql: SqlStorage, { id, author }: { id: string; author: string }) =>
	[itemPlace(id), teamPlace(author)].some((place) => peopleAt(sql, place, false).length > 0);

/** The accounts that work on an item, its author's first. */
export function workersOn(
	sql: SqlStorage,
	{ id, author }: { id: string; author: string }
): string[] {
	const others = sql
		.exec<{ account: string }>(
			`SELECT DISTINCT account FROM person
				WHERE place IN (?, ?) AND accepted = 1 AND role = 'collaborator'`,
			itemPlace(id),
			teamPlace(author)
		)
		.toArray();
	return [author, ...others.map(({ account }) => account)];
}

/** What someone who works on an item needs to know to edit it with others. */
export function worksOnItem(
	sql: SqlStorage,
	row: { id: string; author: string; kind: string },
	account: string
): WorksOn | undefined {
	const role = roleOf(sql, row, account);
	if (!role) return undefined;
	return {
		kind: row.kind as WorkshopKind,
		newest: newestOf(sql, row.id),
		others: isShared(sql, row),
		manages: managesItem(role),
		author: role === 'owner'
	};
}

/** The account that accepted working at `place` under `name`. */
export function personAt(sql: SqlStorage, place: Place, name: string): Named | undefined {
	return sql
		.exec<{ account: string; name: string }>(
			`SELECT account, name FROM person
				WHERE place = ? AND name = ? COLLATE NOCASE AND accepted = 1
					AND role = 'collaborator'`,
			place,
			name
		)
		.toArray()[0];
}

/**
 * Adds someone, or changes what they were added as; why not, or undefined once done. A
 * collaborator is asked first; one who only downloads or tests is there at once, as nobody but
 * the owner sees them.
 */
function invite(
	sql: SqlStorage,
	place: Place,
	who: Named,
	role: ShareRole,
	from: string,
	now: number
): PeopleRefusal | undefined {
	const there = sql
		.exec<{ account: string; role: string }>(
			'SELECT account, role FROM person WHERE place = ?',
			place
		)
		.toArray();
	const accepted = role === 'collaborator' ? 0 : 1;
	const before = there.find((person) => person.account === who.account);
	if (before?.role === role) return 'already';
	if (before) {
		sql.exec(
			'UPDATE person SET role = ?, accepted = ?, from_name = ? WHERE place = ? AND account = ?',
			role,
			accepted,
			from,
			place,
			who.account
		);
		return undefined;
	}
	if (there.length >= MAX_PEOPLE) return 'full';
	sql.exec(
		`INSERT INTO person (place, account, name, from_name, role, accepted, at)
			VALUES (?, ?, ?, ?, ?, ?, ?)`,
		place,
		who.account,
		who.name,
		from,
		role,
		accepted,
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

/** Invites someone to `place` or takes them off it, as `by`; who is there after it. */
export function changePlace(
	sql: SqlStorage,
	place: Place,
	by: Named,
	{ action, name, role = 'collaborator' }: PeopleChange,
	invitee: Named | undefined,
	now: number
): PeopleResult {
	const refused =
		action === 'remove'
			? removeNamed(sql, place, name)
				? undefined
				: 'not-found'
			: invitee
				? invite(sql, place, invitee, role, by.name, now)
				: 'not-found';
	return refused
		? { ok: false, reason: refused }
		: { ok: true, people: peopleAt(sql, place, true) };
}

/** Someone's own answer: yes accepts, no declines or leaves. False when they weren't asked. */
function answerAt(sql: SqlStorage, place: Place, account: string, accept: boolean): boolean {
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

/** Accepts, declines or leaves an item or a team; false when the account wasn't asked. */
export function answerInvitation(
	sql: SqlStorage,
	account: string,
	answer: InvitationAnswer
): boolean {
	if ('item' in answer) return answerAt(sql, itemPlace(answer.item), account, answer.accept);
	const team = [...teamsOf(sql, account, false), ...teamsOf(sql, account)].find(
		({ name }) => name === answer.team
	);
	return team ? answerAt(sql, teamPlace(team.account), account, answer.accept) : false;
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
