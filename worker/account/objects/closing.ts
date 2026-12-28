/** Whether an admin closed the account (core/protocol/account/closing.ts), in its own storage. */
import type { AccountUser as User } from '../../../src/lib/core/protocol/account/account-protocol.ts';
import type { Closing } from '../../../src/lib/core/protocol/account/closing.ts';

export const CLOSING_TABLE = `
	CREATE TABLE IF NOT EXISTS closing (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		held TEXT NOT NULL
	);
`;

/**
 * How an account stands, for admins and what tidies up after deleted ones. To everyone else a
 * closed one is as good as gone: `AccountUser.profile` answers with nothing.
 */
export type Standing =
	| { state: 'open'; user: User }
	| { state: 'closed'; user: User; closing: Closing }
	| { state: 'gone' };

export function readClosing(sql: SqlStorage): Closing | undefined {
	const row = sql.exec<{ held: string }>('SELECT held FROM closing').toArray()[0];
	return row && (JSON.parse(row.held) as Closing);
}

/** The first time it is closed counts, so that nobody can put its end off. */
export function writeClosing(sql: SqlStorage, closing: Closing): Closing {
	sql.exec('INSERT OR IGNORE INTO closing (id, held) VALUES (1, ?)', JSON.stringify(closing));
	return readClosing(sql)!;
}
