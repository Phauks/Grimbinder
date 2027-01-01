/**
 * What a new game of each kind starts as in the Game designer: a small game of no one's, whole,
 * for each shape its rounds have. The app needs none of its own games to make one (Trevor,
 * 2026-12-23: "All games are workshop items").
 */
import ask from '#lib/core/data/ruleset/starts/ask.json';
import bluff from '#lib/core/data/ruleset/starts/bluff.json';
import election from '#lib/core/data/ruleset/starts/election.json';
import oneNight from '#lib/core/data/ruleset/starts/one-night.json';
import place from '#lib/core/data/ruleset/starts/place.json';
import quick from '#lib/core/data/ruleset/starts/quick.json';
import rooms from '#lib/core/data/ruleset/starts/rooms.json';
import trick from '#lib/core/data/ruleset/starts/trick.json';
import word from '#lib/core/data/ruleset/starts/word.json';
import type { TableKindId } from '#lib/core/data/ruleset/table-kinds.ts';

/** Each kind's starts, by id, the first being the one it opens with; no two kinds share an id. */
export const TABLE_STARTS = {
	election,
	'one-night': oneNight,
	word,
	ask,
	place,
	quick,
	bluff,
	trick,
	rooms
} as const satisfies Record<TableKindId, Record<string, object>>;

type StartsOf<K> = K extends TableKindId ? keyof (typeof TABLE_STARTS)[K] : never;
export type TableStartId = StartsOf<TableKindId>;

export const startIds = (kind: TableKindId): TableStartId[] =>
	Object.keys(TABLE_STARTS[kind]) as TableStartId[];

/** The kind of game a start is of, or none for any other id. */
export const kindOfStart = (id: string): TableKindId | undefined =>
	(Object.keys(TABLE_STARTS) as TableKindId[]).find((kind) =>
		Object.hasOwn(TABLE_STARTS[kind], id)
	);

/** The parts of a start, the caller's own to change. */
export function startingParts(id: string): object {
	const kind = kindOfStart(id);
	const starts: Record<string, object> = kind ? TABLE_STARTS[kind] : {};
	return structuredClone(starts[id] ?? {});
}
