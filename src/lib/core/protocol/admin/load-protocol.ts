/**
 * How busy the server is, for the Load tab on the admins' Server page (M219, picked by Trevor,
 * 2026-12-27): requests, slow and failed answers, the busiest parts, and how close Cloudflare's
 * limits are. The figures are Cloudflare's own, and none is about a person: the busiest room or
 * account is only a number. Answers 404 unless an admin asks, as the admins' other routes.
 *
 *   POST /api/admin/load { period } -> LoadReport
 *   POST /api/admin/load/emails LoadSettings -> LoadSettings
 */
import type { LoadWarning } from './load-warnings.ts';

export const ADMIN_LOAD_API = '/api/admin/load';
export const ADMIN_LOAD_EMAILS_API = '/api/admin/load/emails';

export const LOAD_PERIODS = ['hour', 'day', 'week', 'month'] as const;
export type LoadPeriod = (typeof LOAD_PERIODS)[number];

/** The parts the server's work is counted by. */
export const LOAD_PARTS = ['games', 'accounts', 'workshop', 'status', 'other'] as const;
export type LoadPartId = (typeof LOAD_PARTS)[number];

/** Requests a second that one room, account or other single store can take, roughly. */
export const STORE_REQUESTS_A_SECOND = 1000;
/** The memory each one has (developers.cloudflare.com/durable-objects/platform/limits/). */
export const STORE_MEMORY_MB = 128;
/** Paid for by the plan each month (developers.cloudflare.com/workers/platform/pricing/). */
export const MONTH_REQUESTS = 10_000_000;
/** Rows written (developers.cloudflare.com/durable-objects/platform/pricing/). */
export const MONTH_WRITES = 50_000_000;

/** What happened in one bar of the charts. */
export interface LoadBar {
	/** When it starts: a UTC day (`2026-12-27`) or a time (`2026-12-27T20:05:00Z`). */
	at: string;
	requests: number;
	/** How many of them were our own checks: nobody was there. */
	own: number;
	failed: number;
	/** Turned away because one address or account asked too often. */
	refused: number;
	/** How long the slowest 1 in 20 answers took at least; none when nothing was answered. */
	slowMs?: number;
}

export interface LoadPart {
	part: LoadPartId;
	requests: number;
	/** How many of them were our own checks: nobody was there. */
	own: number;
	failed: number;
	/** Half the answers took less than this. */
	usualMs?: number;
	slowMs?: number;
}

/** The requests people made: what the Load tab counts. */
export const byPeople = ({ requests, own }: { requests: number; own: number }) =>
	Math.max(0, requests - own);

/** The whole Cloudflare account's use of what the month includes, and this app's part of it. */
export interface MonthUse {
	all: number;
	app: number;
}

export interface LoadFigures {
	/** Oldest first, with none left out. */
	bars: LoadBar[];
	slowMs?: number;
	/** Busiest first. */
	parts: LoadPart[];
	/** The most one room, account or other store was asked in a minute, a second. */
	busiest?: { part: LoadPartId; perSecond: number };
	memory?: { part: LoadPartId; mb: number };
	month: { requests: MonthUse; writes: MonthUse };
}

/** When admins are emailed. */
export interface LoadSettings {
	on: boolean;
	/** The slowest 1 in 20 answers take longer than this. */
	slowMs: (typeof SLOW_MS)[number];
	/** More than 1 answer in this many fails. */
	failsIn: (typeof FAILS_IN)[number];
	/** This much of a limit is used, in percent. */
	limitPercent: (typeof LIMIT_PERCENT)[number];
}

export const SLOW_MS = [1000, 2000, 5000] as const;
export const FAILS_IN = [1000, 100, 20] as const;
export const LIMIT_PERCENT = [50, 80, 90] as const;

export const LOAD_SETTINGS: LoadSettings = {
	on: true,
	slowMs: 2000,
	failsIn: 100,
	limitPercent: 80
};

export interface LoadReport {
	/** Undefined where Cloudflare's figures can't be read. */
	figures?: LoadFigures;
	settings: LoadSettings;
	/** What is wrong now, as the last check found it. */
	warnings: LoadWarning[];
	/** When that check was; none if it never ran. */
	checkedAt?: number;
}

export function parseLoadPeriod(body: unknown): LoadPeriod | undefined {
	const { period } = (body ?? {}) as { period?: unknown };
	return LOAD_PERIODS.find((each) => each === period);
}

/** The settings as sent or stored; undefined unless each is one of its choices. */
export function parseLoadSettings(body: unknown): LoadSettings | undefined {
	const given = (body ?? {}) as Record<keyof LoadSettings, unknown>;
	const slowMs = SLOW_MS.find((each) => each === given.slowMs);
	const failsIn = FAILS_IN.find((each) => each === given.failsIn);
	const limitPercent = LIMIT_PERCENT.find((each) => each === given.limitPercent);
	if (typeof given.on !== 'boolean' || !slowMs || !failsIn || !limitPercent) return undefined;
	return { on: given.on, slowMs, failsIn, limitPercent };
}
