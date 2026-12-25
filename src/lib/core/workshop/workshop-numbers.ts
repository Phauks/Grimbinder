/**
 * A creator's numbers (Trevor, 2026-12-25): what each version of an item gained each day. Only
 * counts, with no account behind any of them, and only for who works on the item and admins.
 */
import type { WorkshopKind } from './workshop.ts';

/** The signed-in account's items. One item's are at `itemPath(id, 'numbers')`. */
export const WORKSHOP_NUMBERS_API = '/api/workshop/numbers';

/**
 * One UTC day's counts for one version: the day since 1970, the version (0 for favourites, which
 * are the item's), downloads by a device new to the item, downloads by one that had it, and
 * favourites gained less those taken away.
 */
export type NumbersDay = readonly [
	day: number,
	version: number,
	added: number,
	updates: number,
	favourites: number
];

export interface ItemNumbers {
	id: string;
	kind: WorkshopKind;
	name: string;
	/** Every download there has been, those from before days were counted too. */
	downloads: number;
	days: NumbersDay[];
}

export interface WorkshopNumbers {
	/** The first day anything was counted by day (`2026-12-25`); left out before anything is. */
	since?: string;
	items: ItemNumbers[];
}

export interface Gained {
	added: number;
	updates: number;
	favourites: number;
}

const DAY = 24 * 60 * 60 * 1000;

/** `2026-12-25`, as the charts name a day. */
export const dayName = (day: number): string => new Date(day * DAY).toISOString().slice(0, 10);

/** The days from `from` (`2026-12-01`) on. */
const since = (days: readonly NumbersDay[], from: string) =>
	days.filter(([day]) => dayName(day) >= from);

/** What was gained from `from` on; favourites never come out below none. */
export function gained(days: readonly NumbersDay[], from: string): Gained {
	const total = { added: 0, updates: 0, favourites: 0 };
	for (const [, , added, updates, favourites] of since(days, from)) {
		total.added += added;
		total.updates += updates;
		total.favourites += favourites;
	}
	return { ...total, favourites: Math.max(total.favourites, 0) };
}

/** Each version downloaded from `from` on, newest first. */
export function byVersion(
	days: readonly NumbersDay[],
	from: string
): { version: number; added: number; updates: number }[] {
	const versions = new Map<number, { version: number; added: number; updates: number }>();
	for (const [, version, added, updates] of since(days, from)) {
		if (added + updates === 0) continue;
		const row = versions.get(version) ?? { version, added: 0, updates: 0 };
		versions.set(version, {
			version,
			added: row.added + added,
			updates: row.updates + updates
		});
	}
	return [...versions.values()].sort((a, b) => b.version - a.version);
}

/** New downloads by day, for a chart. */
export const addedByDay = (days: readonly NumbersDay[]): [day: string, value: number][] =>
	days.map(([day, , added]) => [dayName(day), added]);
