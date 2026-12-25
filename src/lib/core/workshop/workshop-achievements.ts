/**
 * How many people have each achievement (Trevor, 2026-12-24: "Allow global stats based upon ppl
 * who have achievements"), counted for each Workshop achievements set. An account is counted only
 * once it says so, and then only by which achievements it has: no dates and no games. Everyone
 * sees the shares, worked out once a day and rounded so that nobody can be picked out of them.
 */
import { ACHIEVEMENT_ID, MAX_ACHIEVEMENTS } from '#lib/core/achievements/achievement-set.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { isItemId } from './item-id.ts';
import { WORKSHOP_API } from './workshop.ts';

/** `POST` with `StatsRequest` answers `AchievementStats`; it needs no account. */
export const ACHIEVEMENT_STATS_API = `${WORKSHOP_API}/achievements`;
/** `POST` with `CountRequest` answers `Counted`, for a signed-in account. */
export const ACHIEVEMENT_COUNT_API = `${ACHIEVEMENT_STATS_API}/count`;

/** A set shows no shares until this many people who share theirs have it. */
export const MIN_SHARING = 10;
/** Shares go in steps of 5% until this many people share theirs, then of 1%. */
export const FINE_FROM = 100;
/** The most sets one request may name. */
export const MAX_COUNTED_SETS = 100;

/** A rounded share of people; at either end only that it is `under` or `over` `percent`. */
export interface Share {
	percent: number;
	end?: 'under' | 'over';
}

/** Each achievement's share, by its id in the set. */
export type SetShares = Record<string, Share>;

export interface StatsRequest {
	/** The Workshop items of the sets asked about. */
	items: string[];
}

export interface AchievementStats extends Counted {
	/** By Workshop item; one that isn't public, or that too few people share, is left out. */
	shares: Record<string, SetShares>;
}

/** Which achievements an account has in each set, by Workshop item. */
export type CountedSets = Record<string, string[]>;

/**
 * `start` turns counting on, `update` changes what an account already counted has, and `stop`
 * deletes all of it.
 */
export type CountRequest = { count: 'start' | 'update'; sets: CountedSets } | { count: 'stop' };

export interface Counted {
	/** When this account chose to be counted; null while it isn't. */
	since: number | null;
}

/** The share `have` of `people` is, as everyone sees it; none until enough people share. */
export function shareOf(have: number, people: number): Share | undefined {
	if (people < MIN_SHARING) return undefined;
	const step = people < FINE_FROM ? 5 : 1;
	const exact = (100 * have) / people;
	if (exact < step) return { percent: step, end: 'under' };
	if (exact > 100 - step) return { percent: 100 - step, end: 'over' };
	return { percent: Math.round(exact / step) * step };
}

/** Where a share stands among others, the rarest lowest. */
export const rarity = ({ percent, end }: Share): number =>
	end === 'under' ? 0 : end === 'over' ? 100 : percent;

/** The request's items, or undefined when it isn't one. */
export function readStatsRequest(body: unknown): string[] | undefined {
	if (!isObject(body) || !Array.isArray(body.items)) return undefined;
	const items = [...new Set(body.items)];
	return items.length <= MAX_COUNTED_SETS && items.every(isItemId) ? items : undefined;
}

const isAchievementId = (id: unknown): id is string =>
	typeof id === 'string' && ACHIEVEMENT_ID.test(id);

/** The request, or undefined when it isn't one. */
export function readCountRequest(body: unknown): CountRequest | undefined {
	if (!isObject(body)) return undefined;
	const { count, sets } = body;
	if (count === 'stop') return { count };
	if ((count !== 'start' && count !== 'update') || !isObject(sets)) return undefined;
	const entries = Object.entries(sets);
	if (entries.length > MAX_COUNTED_SETS) return undefined;
	const read: CountedSets = {};
	for (const [item, ids] of entries) {
		if (!isItemId(item) || !Array.isArray(ids)) return undefined;
		if (ids.length > MAX_ACHIEVEMENTS || !ids.every(isAchievementId)) return undefined;
		read[item] = [...new Set(ids)].sort();
	}
	return { count, sets: read };
}
