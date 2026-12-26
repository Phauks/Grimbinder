import type {
	CopyContents,
	CopyState,
	RestoreRequest
} from '#lib/core/protocol/account/admin-copies-protocol.ts';

/** One thing a copy holds, as a row to tick. */
export interface CopyRow {
	key: string;
	kind: 'account' | 'item' | 'report' | 'games';
	/** What the restore asks for; the games come back together, so theirs is empty. */
	id: string;
	name: string;
	state: CopyState;
	/** Games gone, on the row for all of them. */
	count?: number;
}

/** What the copy holds, what is missing now first. Games are one row, there only when any is gone. */
export function copyRows({ accounts, items, reports, gamesGone }: CopyContents): CopyRow[] {
	const row = (kind: CopyRow['kind'], id: string, name: string, state: CopyState): CopyRow => ({
		key: `${kind}:${id}`,
		kind,
		id,
		name,
		state
	});
	const rows = [
		...(gamesGone ? [{ ...row('games', '', '', 'gone'), count: gamesGone }] : []),
		...accounts.map((a) => row('account', a.id, a.email, a.state)),
		...items.map((i) => row('item', i.id, i.name, i.state)),
		...reports.map((r) => row('report', String(r.id), r.title, r.state))
	];
	return [...rows.filter((r) => r.state === 'gone'), ...rows.filter((r) => r.state === 'here')];
}

/** An account can get documents back while it is still here; nothing else can. */
export const canPutBack = (row: CopyRow) => row.state === 'gone' || row.kind === 'account';

export function restoreRequest(chosen: readonly CopyRow[], replace: boolean): RestoreRequest {
	const ids = (kind: CopyRow['kind']) => chosen.filter((r) => r.kind === kind).map((r) => r.id);
	return {
		accounts: ids('account'),
		items: ids('item'),
		reports: ids('report').map(Number),
		games: chosen.some((r) => r.kind === 'games'),
		replace
	};
}
