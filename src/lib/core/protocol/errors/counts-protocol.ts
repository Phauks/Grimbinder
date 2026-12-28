/**
 * Anonymous counts (the Dec 22 app review, point 6): how many games a version of the app
 * started and joined, and which errors it ran into, so the admins see when it breaks for
 * people. Shared by the browser and the Worker (worker/counts.ts).
 *
 * A count names no one. An error is its kind, the part of the app and the line of our code it
 * came from; never its message, which could quote a name or a script. No account, device id,
 * page or address is sent or stored, and the server keeps only a number for each day.
 *
 * Which error and which version goes after COUNT_DAYS. The day's three totals are kept for good
 * (Trevor, 2026-12-23), so the admins can compare one month with another.
 *
 *   POST /api/counts               body: AppCount -> 204
 *   POST /api/admin/counts         body: { days: CountPeriod } -> AppCounts, for admins
 */
import { isObject } from '#lib/core/data/validate.ts';

export const COUNTS_API = '/api/counts';
export const ADMIN_COUNTS_API = '/api/admin/counts';

/** How long which version and which error is kept. */
export const COUNT_DAYS = 90;
/** In days; the last two are for the totals, which are kept for good. */
export const COUNT_PERIODS = [7, 30, 90, 365, 'all'] as const;
export type CountPeriod = (typeof COUNT_PERIODS)[number];

export const COUNT_KINDS = ['game-started', 'game-joined', 'error'] as const;
export type CountKind = (typeof COUNT_KINDS)[number];

/** Which error it was, and nothing about who met it. */
export interface CountedError {
	/** Where in the app: a fixed label such as `grimoire`. */
	area: string;
	/** `TypeError`, `SavedGameError`, ... */
	name: string;
	/** The line of our code, `src/lib/ui/fetch.ts:42`; empty when it isn't known. */
	place: string;
	/** False when nothing in the app caught it. */
	handled: boolean;
}

export interface AppCount {
	kind: CountKind;
	/** The build's commit. */
	build: string;
	error?: CountedError;
}

/** One version's counts over the period. */
export interface VersionCounts {
	build: string;
	/** The first day it was counted, `2026-12-22`. */
	since: string;
	started: number;
	joined: number;
	errors: number;
}

export interface ErrorCount extends CountedError {
	count: number;
	/** The newest version it happened in, and the last day. */
	build: string;
	last: string;
}

/** One day's totals. A day with nothing in it is left out. */
export interface DayCounts {
	/** `2026-12-23`, in UTC. */
	day: string;
	started: number;
	joined: number;
	errors: number;
	/** Sign-in codes not sent because one address asked for too many. */
	refused: number;
}

export interface AppCounts {
	/** The period's days, oldest first. */
	days: DayCounts[];
	/** Newest first, from the last COUNT_DAYS at most. */
	versions: VersionCounts[];
	/** Most often first. */
	errors: ErrorCount[];
}

const BUILD = /^[0-9a-f]{7,40}$/;
const AREA = /^[a-z][a-z0-9-]{0,39}$/;
const NAME = /^[A-Za-z][A-Za-z0-9]{0,59}$/;
const PLACE = /^src\/[\w./+()[\]-]{1,160}:\d{1,6}$/;

/** A count as sent, checked; anything unexpected is dropped rather than stored. */
export function parseAppCount(raw: unknown): AppCount | undefined {
	if (!isObject(raw)) return undefined;
	const kind = COUNT_KINDS.find((k) => k === raw.kind);
	if (!kind || typeof raw.build !== 'string' || !BUILD.test(raw.build)) return undefined;
	const { build } = raw;
	if (kind !== 'error') return { kind, build };
	const error = raw.error;
	if (!isObject(error)) return undefined;
	const { area, name, place, handled } = error;
	if (typeof area !== 'string' || !AREA.test(area)) return undefined;
	if (typeof name !== 'string' || !NAME.test(name)) return undefined;
	if (typeof place !== 'string' || (place && !PLACE.test(place))) return undefined;
	if (typeof handled !== 'boolean') return undefined;
	return { kind, build, error: { area, name, place, handled } };
}

/** The first line of our own code in a resolved stack (source-stack.ts), or empty. */
export function placeOf(stack: string | undefined): string {
	const found = /\b(src\/[^\s:()'"]+):(\d+)/.exec(stack ?? '');
	const place = found ? `${found[1]}:${found[2]}` : '';
	return PLACE.test(place) ? place : '';
}

export function countPeriod(raw: unknown): CountPeriod | undefined {
	return isObject(raw) ? COUNT_PERIODS.find((days) => days === raw.days) : undefined;
}
