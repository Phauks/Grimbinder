/** Whose hand is whose at a room's table, and the names in its log (`RoomTable`). */
import type { OpenTable, TableDone } from '../src/lib/core/open-table/acts.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { numberedNames } from '../src/lib/core/sync/room-names.ts';
import type { HandCounts } from '../src/lib/core/sync/room-table.ts';

export function handCounts(table: OpenTable): HandCounts {
	const counts: HandCounts = {};
	for (const { holder } of table.pieces.values())
		if (holder !== undefined) counts[holder] = (counts[holder] ?? 0) + 1;
	return counts;
}

/** The names of everyone who holds cards and isn't here; none when nobody does. */
export function awayWithCards(
	table: OpenTable,
	{ members }: RoomState,
	present: ReadonlySet<string>
): string[] | undefined {
	const hands = handCounts(table);
	const away = members.filter((m) => hands[m.memberId] && !present.has(m.memberId));
	return away.length ? away.flatMap((m) => m.name ?? []) : undefined;
}

/** The log without the names of people who have left the room, and the lines that changes. */
export function unnamedLog(
	log: readonly TableDone[],
	room: RoomState
): { log: TableDone[]; final: string[] } {
	const names = new Set([
		...room.members.map((m) => m.name),
		...Object.values(numberedNames(room))
	]);
	const left = (name: string | undefined) => name !== undefined && !names.has(name);
	return {
		log: log.map(({ from, to, ...line }) => ({
			...line,
			by: left(line.by) ? '' : line.by,
			...(from === undefined || left(from) ? {} : { from }),
			...(to === undefined || left(to) ? {} : { to })
		})),
		final: log.filter(({ by, from, to }) => [by, from, to].some(left)).map((line) => line.id)
	};
}
