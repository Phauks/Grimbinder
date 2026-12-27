/**
 * The account's Realtime data this month, as Cloudflare measures it, for the voice cost guard
 * (src/lib/core/sync/voice-limits.ts). Read from the GraphQL Analytics API's
 * `callsUsageAdaptiveGroups` (SFU) and `callsTurnUsageAdaptiveGroups` (TURN) with a token that
 * may only read analytics. Every Realtime app and TURN key on the account counts, because the
 * free allowance is the account's. TURN data that reaches the SFU is billed once but counted
 * here twice, so the guard errs early, never late.
 */
import {
	budgetLevel,
	gbOf,
	monthStart,
	voiceLimitsFrom,
	type BudgetLevel,
	type VoiceLimits
} from '../src/lib/core/sync/voice-limits.ts';
import type { VoiceServerMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import type { CallDay } from '../src/lib/core/protocol/admin/call-days-protocol.ts';

export interface VoiceBudgetEnv {
	/** The Cloudflare account whose Realtime use is read. */
	CF_ACCOUNT_ID?: string;
	/** An API token with Account Analytics Read only; without it, use isn't checked. */
	CF_ANALYTICS_TOKEN?: string;
	/** Overrides for the limits; see `voiceLimitsFrom`. */
	VOICE_MAX_WATCHERS?: string;
	VOICE_AUDIO_ONLY_GB?: string;
	VOICE_STOP_GB?: string;
}

/** What a device in the call is told of the data limit: it opens or lets go of its camera. */
export const LEVEL_MESSAGE: Record<BudgetLevel, VoiceServerMessage> = {
	ok: { type: 'voice-cameras-on' },
	'audio-only': { type: 'voice-cameras-off' },
	stop: { type: 'voice-unavailable', reason: 'budget' }
};

const GRAPHQL = 'https://api.cloudflare.com/client/v4/graphql';

/** How long a reading is used before Cloudflare is asked again. */
const FRESH_MS = 5 * 60 * 1000;

const QUERY = `query ($account: string!, $from: Time!, $to: Time!) {
	viewer {
		accounts(filter: { accountTag: $account }) {
			sfu: callsUsageAdaptiveGroups(limit: 1, filter: { datetime_geq: $from, datetime_lt: $to }) {
				sum { egressBytes }
			}
			turn: callsTurnUsageAdaptiveGroups(limit: 1, filter: { datetime_geq: $from, datetime_lt: $to }) {
				sum { egressBytes }
			}
		}
	}
}`;

const DAYS_QUERY = `query ($account: string!, $from: Date!, $to: Date!) {
	viewer {
		accounts(filter: { accountTag: $account }) {
			sfu: callsUsageAdaptiveGroups(limit: 100, filter: { date_geq: $from, date_leq: $to }) {
				dimensions { date }
				sum { egressBytes }
			}
			turn: callsTurnUsageAdaptiveGroups(limit: 100, filter: { date_geq: $from, date_leq: $to }) {
				dimensions { date }
				sum { egressBytes }
			}
		}
	}
}`;

/** One day's data by connection, a page at a time in the connections' order. */
const SESSIONS_PAGE = 10_000;
const SESSIONS_QUERY = `query ($account: string!, $day: Date!, $after: string!) {
	viewer {
		accounts(filter: { accountTag: $account }) {
			sfu: callsUsageAdaptiveGroups(
				limit: ${SESSIONS_PAGE}
				filter: { date: $day, sessionId_gt: $after }
				orderBy: [sessionId_ASC]
			) {
				dimensions { sessionId }
				sum { egressBytes }
			}
		}
	}
}`;

interface UsageGroup {
	dimensions?: { date?: string; sessionId?: string };
	sum?: { egressBytes?: number };
}

interface UsageAnswer {
	data?: { viewer?: { accounts?: { sfu?: UsageGroup[]; turn?: UsageGroup[] }[] } };
	errors?: unknown[] | null;
}

/** Every group Cloudflare answers with, SFU and TURN; undefined when it can't be read. */
async function readUsage(
	env: VoiceBudgetEnv,
	query: string,
	variables: Record<string, string>,
	fetcher: typeof fetch
): Promise<UsageGroup[] | undefined> {
	if (!env.CF_ACCOUNT_ID || !env.CF_ANALYTICS_TOKEN) return undefined;
	try {
		const response = await fetcher(GRAPHQL, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`,
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({ query, variables: { account: env.CF_ACCOUNT_ID, ...variables } })
		});
		const json = (await response.json()) as UsageAnswer;
		const account = json.data?.viewer?.accounts?.[0];
		if (response.ok && !json.errors?.length && account)
			return [...(account.sfu ?? []), ...(account.turn ?? [])];
		console.error('voice budget: usage not read', response.status);
	} catch (error) {
		console.error('voice budget: usage not read', String(error));
	}
	return undefined;
}

const bytesOf = (groups: readonly UsageGroup[]) =>
	groups.reduce((total, group) => total + (group.sum?.egressBytes ?? 0), 0);

const workerFetch: typeof fetch = (input, init) => fetch(input, init);

/** The GB sent on each UTC day from `from` to `to`; none when it can't be read. */
export async function recentCallDays(
	env: VoiceBudgetEnv,
	from: string,
	to: string,
	fetcher = workerFetch
): Promise<CallDay[]> {
	const groups = (await readUsage(env, DAYS_QUERY, { from, to }, fetcher)) ?? [];
	const byDay = Map.groupBy(groups, (group) => group.dimensions?.date ?? '');
	byDay.delete('');
	return [...byDay].map(([day, all]) => ({ day, gb: gbOf(bytesOf(all)) }));
}

/**
 * The bytes our call service sent to each device's connection on one UTC day, by the id it was
 * made with (realtime-sfu.ts `newSession`); undefined when they can't be read. Cloudflare counts
 * from samples, so a figure is close, not exact.
 */
export async function callBytesOfDay(
	env: VoiceBudgetEnv,
	day: string,
	fetcher = workerFetch
): Promise<[session: string, bytes: number][] | undefined> {
	const sent: [string, number][] = [];
	for (let after = ''; ;) {
		const page = await readUsage(env, SESSIONS_QUERY, { day, after }, fetcher);
		if (!page) return undefined;
		for (const { dimensions, sum } of page) {
			if (dimensions?.sessionId && sum?.egressBytes)
				sent.push([dimensions.sessionId, sum.egressBytes]);
		}
		const next = page.at(-1)?.dimensions?.sessionId;
		if (page.length < SESSIONS_PAGE || !next) return sent;
		after = next;
	}
}

/** The last reading in this isolate, shared by the rooms it runs. */
let reading: { at: number; gb: number | undefined } | undefined;

/** The account's Realtime GB sent this month, or `undefined` when it can't be read. */
export async function monthUsageGb(
	env: VoiceBudgetEnv,
	now: Date = new Date(),
	fetcher = workerFetch
): Promise<number | undefined> {
	if (!env.CF_ACCOUNT_ID || !env.CF_ANALYTICS_TOKEN) return undefined;
	if (reading && now.getTime() - reading.at < FRESH_MS) return reading.gb;
	const period = { from: monthStart(now).toISOString(), to: now.toISOString() };
	const groups = await readUsage(env, QUERY, period, fetcher);
	const gb = groups && gbOf(bytesOf(groups));
	// A failed reading is kept as long as a good one, so a broken token doesn't ask every time.
	reading = { at: now.getTime(), gb };
	return gb;
}

/** The room limits and where the account's use stands. */
export async function voiceBudget(
	env: VoiceBudgetEnv,
	now?: Date,
	fetcher?: typeof fetch
): Promise<{ limits: VoiceLimits; level: BudgetLevel; usedGb: number | undefined }> {
	const limits = voiceLimitsFrom({
		watchers: env.VOICE_MAX_WATCHERS,
		audioOnlyGb: env.VOICE_AUDIO_ONLY_GB,
		stopGb: env.VOICE_STOP_GB
	});
	const usedGb = await monthUsageGb(env, now, fetcher);
	return { limits, level: budgetLevel(usedGb, limits), usedGb };
}
