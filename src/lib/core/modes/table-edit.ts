/**
 * What the edits of every kind of game the app runs itself share (`elections/edit.ts`,
 * `one-night/edit.ts`): new ids, settings taken in and out, and the setup sheet, how many of
 * each role a table of each size is dealt.
 */

/** How many of each role is dealt, by player count. */
export type Counts = Readonly<Record<string, Readonly<Record<string, number>>>>;

/** The object without one of its settings. */
export function without<T extends object, K extends keyof T>(object: T, key: K): Omit<T, K> {
	const next = { ...object };
	delete next[key];
	return next;
}

/** The object with a setting changed, or left out when undefined. */
export const withSetting = <T extends object, K extends keyof T>(
	object: T,
	key: K,
	value: T[K] | undefined
): T => (value === undefined ? (without(object, key) as T) : { ...object, [key]: value });

/** An id for a new team, role or card, from its name, that none of `taken` has. */
export function newId(name: string, taken: readonly { readonly id: string }[]): string {
	const plain = name
		.normalize('NFKD')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^[^a-z]+|-+$/g, '')
		.slice(0, 30);
	const base = plain || 'new';
	const used = new Set(taken.map((t) => t.id));
	let id = base;
	for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
	return id;
}

/** The player count of the sheet's nearest to this one, which a new count is dealt like. */
export function nearestCount(counts: Counts, players: number): number {
	const known = Object.keys(counts).map(Number);
	return known.reduce(
		(a, b) => (Math.abs(b - players) < Math.abs(a - players) ? b : a),
		known[0] ?? 0
	);
}

/**
 * A row for every count from `min` to `max` players. A new count deals as the nearest one with
 * a player more or fewer of its commonest role.
 */
export function countsBetween(counts: Counts, min: number, max: number): Counts {
	const next: Record<string, Readonly<Record<string, number>>> = {};
	for (let players = min; players <= max; players++) {
		const from = nearestCount(counts, players);
		next[players] = counts[players] ?? rowOf(counts[from] ?? {}, players - from);
	}
	return next;
}

/** A row for `more` players more, or fewer when below 0, of its commonest role. */
function rowOf(row: Readonly<Record<string, number>>, more: number) {
	const next = { ...row };
	const step = Math.sign(more);
	for (let n = 0; n < Math.abs(more); n++) {
		const [role] = Object.entries(next).sort((a, b) => b[1] - a[1])[0] ?? [];
		if (role) next[role] = Math.max(0, next[role]! + step);
	}
	return next;
}

/** How many of a role a table of this many players is dealt; none leaves it off the row. */
export function withDealt(counts: Counts, players: number, role: string, count: number): Counts {
	const row: Record<string, number> = { ...counts[players], [role]: count };
	if (!count) delete row[role];
	return { ...counts, [players]: row };
}

/** Without a role: its seats go to `heir`. */
export function withoutDealt(counts: Counts, id: string, heir: string | undefined): Counts {
	return Object.fromEntries(
		Object.entries(counts).map(([players, row]) => {
			const left: Record<string, number> = without(row, id);
			if (heir && row[id]) left[heir] = (left[heir] ?? 0) + row[id];
			return [players, left];
		})
	);
}

/** The number of players a view of the game opens on, a usual table's, or the one `chosen`. */
export const tableShown = (
	{ setup: { min, max } }: { setup: { min: number; max: number } },
	chosen?: number
): number => Math.min(max, Math.max(min, chosen ?? min + 3));
