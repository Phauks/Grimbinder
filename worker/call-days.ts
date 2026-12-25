import {
	ADMIN_CALL_DAYS_API,
	type CallDay,
	type CallDays
} from '../src/lib/core/protocol/admin/call-days-protocol.ts';
import { getUser, sameOriginJson, type Env } from './account/routes.ts';
import { isAdmin } from './admins.ts';
import { dayOf } from './day-totals.ts';
import { gameLedger, type GameLedgerEnv } from './game-ledger.ts';
import { noStore, text } from './http.ts';
import { recentCallDays, type VoiceBudgetEnv } from './voice-budget.ts';

/** A month and a day or two spare: Cloudflare answers for 32 days back at most. */
const LOOK_BACK_MS = 30 * 24 * 60 * 60 * 1000;

/** Saves Cloudflare's figures for the last days, before it drops them (nightly, index.ts). */
export async function keepCallDays(
	env: GameLedgerEnv & VoiceBudgetEnv,
	now: number
): Promise<CallDay[]> {
	const days = await recentCallDays(env, dayOf(now - LOOK_BACK_MS), dayOf(now));
	if (days.length) await gameLedger(env)?.keepCallDays(days);
	return days;
}

/** Every day kept, today's so far with them. */
export async function everyCallDay(env: GameLedgerEnv & VoiceBudgetEnv): Promise<CallDay[]> {
	const now = Date.now();
	const recent = await recentCallDays(env, dayOf(now - LOOK_BACK_MS), dayOf(now));
	try {
		const ledger = gameLedger(env);
		if (recent.length) await ledger?.keepCallDays(recent);
		return (await ledger?.callDays()) ?? recent;
	} catch (e) {
		// A preview may be newer than the shared data Worker, which then can't keep them yet.
		console.error('call days not read from the ledger', e);
		return recent;
	}
}

/** `POST /api/admin/call-days` (call-days-protocol.ts). Undefined for other paths. */
export async function handleCallDays(
	request: Request,
	env: Env & VoiceBudgetEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== ADMIN_CALL_DAYS_API) return undefined;
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);
	return Response.json({ days: await everyCallDay(env) } satisfies CallDays, { headers: noStore });
}
