/**
 * What was reported about each account in some time, and what admins took down of its, from the
 * ReportBox's reports and admin log. Counted when an admin looks, never kept: a report that is
 * deleted no longer counts, and who sent one is only told apart here, never passed on.
 */
import type { AccountRecord } from '../../src/lib/core/protocol/admin/usage-protocol.ts';
import {
	isClosedStatus,
	type ReportStatus
} from '../../src/lib/core/protocol/reports/reports-protocol.ts';

type ReportRow = { id: number; status: ReportStatus; sender: string | null; account: string };

/** By account; one with nothing is left out. */
export function recordsBetween(sql: SqlStorage, from: number, to: number): AccountRecord[] {
	const reports = sql
		.exec<ReportRow>(
			`SELECT id, status, user_id AS sender, json_extract(about, '$.account') AS account
				FROM reports WHERE account IS NOT NULL AND created_at >= ? AND created_at < ?`,
			from,
			to
		)
		.toArray();
	// Closing one that broke no rule, and doing what its person asked for, isn't upholding it.
	const upheld = new Set(
		sql
			.exec<{ report: number }>(
				`SELECT DISTINCT json_extract(line, '$.report') AS report FROM admin_log
					WHERE report IS NOT NULL AND json_extract(line, '$.rule') <> 'asked'
						AND json_extract(line, '$.action') <> 'nothing'`
			)
			.toArray()
			.map(({ report }) => report)
	);
	const down = new Map(
		sql
			.exec<{ account: string; n: number }>(
				`SELECT json_extract(line, '$.account') AS account,
						COUNT(DISTINCT json_extract(line, '$.item')) AS n
					FROM admin_log WHERE at >= ? AND at < ? AND account IS NOT NULL
						AND json_extract(line, '$.action') IN ('item-removed', 'item-hidden')
					GROUP BY account`,
				from,
				to
			)
			.toArray()
			.map(({ account, n }) => [account, n])
	);

	const about = Map.groupBy(reports, ({ account }) => account);
	return [...new Set([...about.keys(), ...down.keys()])].map((account) => {
		const its = about.get(account) ?? [];
		const held = its.filter(({ id }) => upheld.has(id));
		const open = its.filter(({ id, status }) => !upheld.has(id) && !isClosedStatus(status));
		return {
			account,
			open: open.length,
			upheld: held.length,
			reporters: new Set([...held, ...open].map(({ sender }) => sender)).size,
			takenDown: down.get(account) ?? 0
		};
	});
}
