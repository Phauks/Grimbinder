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

interface UsageAnswer {
	data?: {
		viewer?: {
			accounts?: {
				sfu?: { sum?: { egressBytes?: number } }[];
				turn?: { sum?: { egressBytes?: number } }[];
			}[];
		};
	};
	errors?: unknown[] | null;
}

/** The last reading in this isolate, shared by the rooms it runs. */
let reading: { at: number; gb: number | undefined } | undefined;

/** The account's Realtime GB sent this month, or `undefined` when it can't be read. */
export async function monthUsageGb(
	env: VoiceBudgetEnv,
	now: Date = new Date(),
	fetcher: typeof fetch = (input, init) => fetch(input, init)
): Promise<number | undefined> {
	if (!env.CF_ACCOUNT_ID || !env.CF_ANALYTICS_TOKEN) return undefined;
	if (reading && now.getTime() - reading.at < FRESH_MS) return reading.gb;
	let gb: number | undefined;
	try {
		const response = await fetcher(GRAPHQL, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`,
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({
				query: QUERY,
				variables: {
					account: env.CF_ACCOUNT_ID,
					from: monthStart(now).toISOString(),
					to: now.toISOString()
				}
			})
		});
		const json = (await response.json()) as UsageAnswer;
		const account = json.data?.viewer?.accounts?.[0];
		if (response.ok && !json.errors?.length && account) {
			const bytes = (groups: { sum?: { egressBytes?: number } }[] | undefined) =>
				(groups ?? []).reduce((total, group) => total + (group.sum?.egressBytes ?? 0), 0);
			gb = gbOf(bytes(account.sfu) + bytes(account.turn));
		} else {
			console.error('voice budget: usage not read', response.status);
		}
	} catch (error) {
		console.error('voice budget: usage not read', String(error));
	}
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
