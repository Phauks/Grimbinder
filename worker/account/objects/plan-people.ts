/**
 * Who shares the Pro plan this account pays for (core/payments/shared-plan.ts), in its own
 * storage: their account ids alone. Whose plans it is on itself is in moderation.ts, with the other
 * Pro it was given.
 */
import {
	MAX_PLACES_GIVEN,
	peopleOn,
	PLACES_GIVEN_MS,
	type PlanPerson
} from '../../../src/lib/core/payments/shared-plan.ts';

export const PLAN_PEOPLE_TABLES = `
	CREATE TABLE IF NOT EXISTS plan_person (
		id TEXT PRIMARY KEY,
		subscription TEXT NOT NULL,
		at INTEGER NOT NULL
	);
	-- When a place was given to someone, never to whom.
	CREATE TABLE IF NOT EXISTS plan_place (at INTEGER NOT NULL);
`;

/** A place this account has on the plan `from` pays for. */
export interface OnPlan {
	from: string;
	at: number;
	until: number;
}

/** The longest first, as moderation.ts shows. */
export const onPlans = (sql: SqlStorage): OnPlan[] =>
	sql
		.exec<OnPlan & Record<string, SqlStorageValue>>(
			'SELECT payer_id AS "from", at, until FROM shared_plan ORDER BY until DESC'
		)
		.toArray();

/** Forgets the places given too long ago to count: with each new one, and nightly. */
export const dropOldPlaces = (sql: SqlStorage, now: number): void =>
	void sql.exec('DELETE FROM plan_place WHERE at <= ?', now - PLACES_GIVEN_MS);

export type PeopleChange =
	{ add: string; to: { id: string; plan: string }; now: number } | { drop: string };

export interface PlanPeople {
	/** Who is on its plan, in the order they were added. */
	people: PlanPerson[];
	/** Whose plans it is on. */
	payers: string[];
	/** Why nobody was added: every place is taken, or they changed too often. */
	refused?: 'full' | 'often';
}

export function planPeople(sql: SqlStorage, change?: PeopleChange): PlanPeople {
	const refused = change && changePeople(sql, change);
	return {
		people: readPeople(sql),
		payers: onPlans(sql).map(({ from }) => from),
		...(refused && { refused })
	};
}

const readPeople = (sql: SqlStorage): PlanPerson[] =>
	sql
		.exec<PlanPerson & Record<string, SqlStorageValue>>(
			'SELECT id, subscription, at FROM plan_person ORDER BY at, id'
		)
		.toArray();

function changePeople(sql: SqlStorage, change: PeopleChange): PlanPeople['refused'] {
	if ('drop' in change) {
		sql.exec('DELETE FROM plan_person WHERE id = ?', change.drop);
		return undefined;
	}
	const { add, to, now } = change;
	const on = readPeople(sql).filter(({ subscription }) => subscription === to.id);
	if (on.some(({ id }) => id === add)) return undefined;
	if (on.length >= peopleOn(to.plan) - 1) return 'full';
	dropOldPlaces(sql, now);
	const { given } = sql.exec<{ given: number }>('SELECT count(*) AS given FROM plan_place').one();
	if (given >= MAX_PLACES_GIVEN) return 'often';
	sql.exec('INSERT INTO plan_place (at) VALUES (?)', now);
	sql.exec(
		'INSERT OR REPLACE INTO plan_person (id, subscription, at) VALUES (?, ?, ?)',
		add,
		to.id,
		now
	);
	return undefined;
}
