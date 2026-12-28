/**
 * How busy the server is, from Cloudflare's own figures, which it keeps for 90 days and answers
 * for at most 32 at a time. They come a few minutes late, and are worked out from samples when
 * there are many.
 */
import {
	ADMIN_LOAD_API,
	ADMIN_LOAD_EMAILS_API,
	byPeople,
	LOAD_PARTS,
	parseLoadPeriod,
	parseLoadSettings,
	type LoadBar,
	type LoadFigures,
	type LoadPart,
	type LoadPartId,
	type LoadPeriod,
	type LoadReport,
	type MonthUse
} from '../src/lib/core/protocol/admin/load-protocol.ts';
import { getUser, readBody, sameOriginJson, type Env } from './account/routes.ts';
import { isAdmin } from './admins.ts';
import { askAnalytics, type AnalyticsEnv } from './cloudflare-analytics.ts';
import { noStore, text } from './http.ts';

import { NOBODY } from './health.ts';
import {
	APP_WORKER,
	CHECKED_PARTS,
	OUR_WORKERS,
	PART_STORES,
	partOf,
	SITE_ASKS,
	SLOW_ANYWAY
} from './load-parts.ts';
import { readLoadCheck, readLoadSettings, saveLoadSettings } from './load-state.ts';
import { reportBox } from './report-box.ts';
import type { MaintenanceEnv } from './room-maintenance.ts';

const MINUTE = 60_000;

/** The time looked at, and the bars it is cut into. */
export interface LoadSpan {
	from: number;
	to: number;
	bar: 5 | 60 | 1440;
}

/** Cloudflare's name for the start of a bar this many minutes long. */
const BAR_NAMES = { 5: 'datetimeFiveMinutes', 60: 'datetimeHour', 1440: 'date' } as const;
const BARS: Record<LoadPeriod, { bar: LoadSpan['bar']; count: number }> = {
	hour: { bar: 5, count: 12 },
	day: { bar: 60, count: 24 },
	week: { bar: 1440, count: 7 },
	month: { bar: 1440, count: 30 }
};

/** Whole bars, the last one still going on. */
export function spanOf(period: LoadPeriod, now: number): LoadSpan {
	const { bar, count } = BARS[period];
	const size = bar * MINUTE;
	return { from: Math.floor(now / size) * size - (count - 1) * size, to: now, bar };
}

/** Production's own answers: a preview is where something slow or broken is tried. */
const APP = 'datetime_geq: $from, datetime_lt: $to, scriptName: $app, isPreview: 0';
const STORES = 'datetime_geq: $from, datetime_lt: $to, scriptName_in: $ours, isPreview: 0';
/** A socket has no status and lasts for hours. */
const ANSWERED =
	'status: "success", httpResponseStatus_geq: 200, httpResponseStatus_lt: 500, httpResponseStatus_neq: 429';
/**
 * Only what the server waits for. A message on a room's socket is not: its time runs on while the
 * room has a timer set, for the 2 seconds between two signs of life from a computer that carries
 * the call (call-host.ts).
 */
const WAITED_FOR = 'status: "success", type: "jsrpc"';
const SPEED = 'quantiles { wallTimeP50 wallTimeP95 }';

const speedOf = (name: string, filter: string) => `
	${name}: durableObjectsInvocationsAdaptiveGroups(limit: 1, filter: { ${STORES}, ${WAITED_FOR}, ${filter} }) { ${SPEED} }`;
const KNOWN_PARTS = LOAD_PARTS.filter((part) => part !== 'other');

const queryOf = (bar: LoadSpan['bar']) => `query (
	$account: string!, $from: Time!, $to: Time!, $month: Time!, $app: string!, $ours: [string!],
	${KNOWN_PARTS.map((part) => `$${part}: [string!]`).join(', ')}, $known: [string!], $nobody: string!
) {
	viewer {
		accounts(filter: { accountTag: $account }) {
			answers: workersInvocationsAdaptive(limit: 10000, filter: { ${APP} }) {
				dimensions { at: ${BAR_NAMES[bar]} status httpResponseStatus }
				sum { requests }
			}
			speeds: workersInvocationsAdaptive(limit: 100, filter: { ${APP}, ${ANSWERED} }) {
				dimensions { at: ${BAR_NAMES[bar]} }
				${SPEED}
			}
			speed: workersInvocationsAdaptive(limit: 1, filter: { ${APP}, ${ANSWERED} }) { ${SPEED} }
			stores: durableObjectsInvocationsAdaptiveGroups(limit: 1000, filter: { ${STORES} }) {
				dimensions { namespaceId status }
				sum { requests }
			}
			checks: durableObjectsInvocationsAdaptiveGroups(
				limit: 100
				filter: { ${STORES}, namespaceId_in: $games, name: $nobody }
			) {
				dimensions { at: ${BAR_NAMES[bar]} }
				sum { requests }
			}
			${KNOWN_PARTS.map((part) => speedOf(part, `namespaceId_in: $${part}`)).join('')}
			${speedOf('other', 'namespaceId_notin: $known')}
			busiest: durableObjectsInvocationsAdaptiveGroups(
				limit: 1
				filter: { ${STORES} }
				orderBy: [sum_requests_DESC]
			) {
				dimensions { namespaceId objectId datetimeMinute }
				sum { requests }
			}
			memory: durableObjectsPeriodicGroups(
				limit: 1000
				filter: { datetime_geq: $from, datetime_lt: $to }
			) {
				dimensions { namespaceId }
				max { memoryUsageBytes }
			}
			monthRequests: workersInvocationsAdaptive(
				limit: 1000
				filter: { datetime_geq: $month, datetime_lt: $to }
			) {
				dimensions { scriptName }
				sum { requests }
			}
			monthWrites: durableObjectsPeriodicGroups(
				limit: 1000
				filter: { datetime_geq: $month, datetime_lt: $to }
			) {
				dimensions { namespaceId }
				sum { rowsWritten }
			}
			ourStores: durableObjectsInvocationsAdaptiveGroups(
				limit: 1000
				filter: { datetime_geq: $month, datetime_lt: $to, scriptName_in: $ours }
			) {
				dimensions { namespaceId }
			}
		}
	}
}`;

interface Speed {
	quantiles: { wallTimeP50: number; wallTimeP95: number };
}
interface Requests<D> {
	dimensions: D;
	sum: { requests: number };
}
/** Cloudflare's answer to `queryOf`. */
export interface LoadAnswer extends Record<LoadPartId, Speed[]> {
	answers: Requests<{ at: string; status: string; httpResponseStatus: number }>[];
	speeds: (Speed & { dimensions: { at: string } })[];
	speed: Speed[];
	stores: Requests<{ namespaceId: string; status: string }>[];
	/** The status page's checks, by the room only they ask. */
	checks: Requests<{ at: string }>[];
	busiest: Requests<{ namespaceId: string }>[];
	memory: { dimensions: { namespaceId: string }; max: { memoryUsageBytes: number } }[];
	monthRequests: Requests<{ scriptName: string }>[];
	monthWrites: { dimensions: { namespaceId: string }; sum: { rowsWritten: number } }[];
	ourStores: { dimensions: { namespaceId: string } }[];
}

/** Someone closing the app or losing their connection is no failure of ours. */
const NOT_OUR_FAULT = new Set([
	'success',
	'clientDisconnected',
	'responseStreamDisconnected',
	'canceled'
]);
/** 503 is what a site closed for maintenance answers, and what a part that is switched off does. */
const failed = (status: string, http = 0) =>
	!NOT_OUR_FAULT.has(status) || (http >= 500 && http !== 503);

const ms = (microseconds: number) => Math.round(microseconds / 1000);
const total = <T>(rows: readonly T[], amount: (row: T) => number) =>
	rows.reduce((sum, row) => sum + amount(row), 0);
const requestsOf = ({ sum }: { sum: { requests: number } }) => sum.requests;

const barStart = (at: number, bar: LoadSpan['bar']) =>
	bar === 1440 ? new Date(at).toISOString().slice(0, 10) : toSecond(at);
const toSecond = (at: number) => `${new Date(at).toISOString().slice(0, 19)}Z`;

/** Of the website's requests, for this many checks: theirs, and our own load check every fifth minute. */
const siteOwn = (checks: number) => Math.round(checks * SITE_ASKS + checks / 5);

function barsOf({ answers, speeds, checks }: LoadAnswer, { from, to, bar }: LoadSpan): LoadBar[] {
	const size = bar * MINUTE;
	const byBar = Map.groupBy(answers, ({ dimensions }) => dimensions.at);
	const speedAt = new Map(speeds.map((row) => [row.dimensions.at, row.quantiles.wallTimeP95]));
	const checksAt = new Map(checks.map((row) => [row.dimensions.at, requestsOf(row)]));
	const first = Math.floor(from / size) * size;
	return Array.from({ length: Math.ceil((to - first) / size) }, (_, i) => {
		const at = barStart(first + i * size, bar);
		const rows = byBar.get(at) ?? [];
		const slow = speedAt.get(at);
		return {
			at,
			requests: total(rows, requestsOf),
			own: siteOwn(checksAt.get(at) ?? 0),
			failed: total(
				rows.filter(({ dimensions: d }) => failed(d.status, d.httpResponseStatus)),
				requestsOf
			),
			refused: total(
				rows.filter(({ dimensions }) => dimensions.httpResponseStatus === 429),
				requestsOf
			),
			...(slow !== undefined && { slowMs: ms(slow) })
		};
	});
}

function partsOf(answer: LoadAnswer): LoadPart[] {
	const checks = total(answer.checks, requestsOf);
	return LOAD_PARTS.map((part) => {
		const rows = answer.stores.filter(({ dimensions }) => partOf(dimensions.namespaceId) === part);
		const speed = answer[part][0]?.quantiles;
		return {
			part,
			requests: total(rows, requestsOf),
			own: CHECKED_PARTS.includes(part) ? checks : 0,
			failed: total(
				rows.filter(({ dimensions }) => failed(dimensions.status)),
				requestsOf
			),
			...(speed && { usualMs: ms(speed.wallTimeP50), slowMs: ms(speed.wallTimeP95) })
		};
	}).sort((a, b) => byPeople(b) - byPeople(a));
}

/** The Load tab's figures from Cloudflare's answer. */
export function figuresFrom(answer: LoadAnswer, span: LoadSpan): LoadFigures {
	const ours = new Set(
		[...answer.ourStores, ...answer.stores].map(({ dimensions }) => dimensions.namespaceId)
	);
	const [speed] = answer.speed;
	const [busiest] = answer.busiest;
	const [memory] = answer.memory
		.filter(({ dimensions }) => ours.has(dimensions.namespaceId))
		.sort((a, b) => b.max.memoryUsageBytes - a.max.memoryUsageBytes);
	const use = <T>(rows: readonly T[], amount: (row: T) => number, isOurs: (row: T) => boolean) =>
		({ all: total(rows, amount), app: total(rows.filter(isOurs), amount) }) satisfies MonthUse;
	return {
		bars: barsOf(answer, span),
		...(speed && { slowMs: ms(speed.quantiles.wallTimeP95) }),
		parts: partsOf(answer),
		...(busiest && {
			busiest: {
				part: partOf(busiest.dimensions.namespaceId),
				perSecond: Math.ceil(busiest.sum.requests / 60)
			}
		}),
		...(memory && {
			memory: {
				part: partOf(memory.dimensions.namespaceId),
				mb: Math.round(memory.max.memoryUsageBytes / 1_000_000)
			}
		}),
		month: {
			requests: use(answer.monthRequests, requestsOf, ({ dimensions }) =>
				OUR_WORKERS.includes(dimensions.scriptName)
			),
			writes: use(
				answer.monthWrites,
				({ sum }) => sum.rowsWritten,
				({ dimensions }) => ours.has(dimensions.namespaceId)
			)
		}
	};
}

/** The figures for `span`; undefined when Cloudflare's can't be read. */
export async function readLoad(
	env: AnalyticsEnv,
	span: LoadSpan
): Promise<LoadFigures | undefined> {
	const at = new Date(span.to);
	const month = Date.UTC(at.getUTCFullYear(), at.getUTCMonth());
	const answer = await askAnalytics<LoadAnswer>(env, 'load', queryOf(span.bar), {
		from: toSecond(span.from),
		to: toSecond(span.to),
		month: toSecond(month),
		app: APP_WORKER,
		ours: OUR_WORKERS,
		...PART_STORES,
		nobody: NOBODY,
		known: [...Object.values(PART_STORES).flat(), SLOW_ANYWAY]
	});
	return answer && figuresFrom(answer, span);
}

/** `/api/admin/load` and what is under it (load-protocol.ts). Undefined for other paths. */
export async function handleLoad(
	request: Request,
	env: Env & AnalyticsEnv & MaintenanceEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== ADMIN_LOAD_API && url.pathname !== ADMIN_LOAD_EMAILS_API) return undefined;
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);
	const body = await readBody(request);

	if (url.pathname === ADMIN_LOAD_EMAILS_API) {
		const settings = parseLoadSettings(body);
		if (!settings) return text('Bad request', 400);
		if (!(await saveLoadSettings(env, settings)))
			return text('Warning emails are not available on this site', 503);
		const line = { at: Date.now(), admin: auth.userId, action: 'load-emails' } as const;
		await reportBox(env).addLog(line);
		return Response.json(settings, { headers: noStore });
	}

	const period = parseLoadPeriod(body);
	if (!period) return text('Bad request', 400);
	const [figures, settings, { open, checkedAt }] = await Promise.all([
		readLoad(env, spanOf(period, Date.now())),
		readLoadSettings(env),
		readLoadCheck(env)
	]);
	const report: LoadReport = {
		...(figures && { figures }),
		settings,
		warnings: open,
		...(checkedAt !== undefined && { checkedAt })
	};
	return Response.json(report, { headers: noStore });
}
