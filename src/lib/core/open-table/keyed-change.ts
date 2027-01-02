/** What a table's scripts put out, sent as what changed among it: each thing by its id. */
export interface KeyedChange<T> {
	set: T[];
	gone: string[];
	/** Starts afresh: what isn't in `set` is gone. */
	all?: true;
}

/** What makes `now` out of `was`, or none when they are the same; with no `was`, all of it. */
export function keyedChange<T extends { id: string }>(
	was: readonly T[] | undefined,
	now: readonly T[]
): KeyedChange<T> | undefined {
	if (!was) return { set: [...now], gone: [], all: true };
	const before = new Map(was.map((one) => [one.id, JSON.stringify(one)]));
	const set = now.filter((one) => before.get(one.id) !== JSON.stringify(one));
	for (const { id } of now) before.delete(id);
	const gone = [...before.keys()];
	return set.length || gone.length ? { set, gone } : undefined;
}

export function keyedChanged<T extends { id: string }>(
	was: readonly T[],
	{ set, gone, all }: KeyedChange<T>,
	most: number
): T[] {
	const next = new Map(all ? [] : was.map((one) => [one.id, one]));
	for (const id of gone) next.delete(id);
	for (const one of set) next.set(one.id, one);
	return [...next.values()].slice(0, most);
}

/** The ids in this JSON that are gone. */
export const readGone = (raw: unknown, most: number): string[] =>
	Array.isArray(raw) ? raw.slice(0, most).filter((id) => typeof id === 'string') : [];
