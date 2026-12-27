/** What each account used, for admins (core/protocol/admin/usage-protocol.ts). */
import type { StoredLogLine } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import {
	ADMIN_PERSON_USAGE_API,
	ADMIN_USAGE_API,
	usageMonth,
	usageMonths,
	type PersonUsage,
	type UsageList,
	type UsageNumbers
} from '../../src/lib/core/protocol/admin/usage-protocol.ts';
import { isClosedStatus } from '../../src/lib/core/protocol/reports/reports-protocol.ts';
import { directoryStub, userStub, type AccountDirectory } from '../account/objects.ts';
import { getUser, sameOriginJson, type Env } from '../account/routes.ts';
import { isAdmin } from '../admins.ts';
import { everyCallDay } from '../call-days.ts';
import { dayOf } from '../day-totals.ts';
import type { GameLedgerEnv } from '../game-ledger.ts';
import { noStore, text } from '../http.ts';
import { fileRoom } from '../payments/providers.ts';
import { ownerUsed } from '../record/space.ts';
import { reportBox } from '../report-box.ts';
import type { RecordEnv } from '../room-record.ts';
import type { VoiceBudgetEnv } from '../voice-budget.ts';
import { workshop } from '../workshop-api.ts';

type UsageEnv = Env & GameLedgerEnv & VoiceBudgetEnv & Pick<RecordEnv, 'RECORDINGS'>;

/** Undefined for other paths. */
export async function handleAdminUsage(
	request: Request,
	env: UsageEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== ADMIN_USAGE_API && url.pathname !== ADMIN_PERSON_USAGE_API) return undefined;
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);
	const directory = directoryStub(env);
	if (!directory) return text('Not found', 404);
	const body = (await request.json().catch(() => ({}))) as Record<string, unknown> | null;
	const now = Date.now();

	if (url.pathname === ADMIN_USAGE_API) {
		const month = usageMonths(now).find((each) => each === body?.month) ?? usageMonth(now);
		return Response.json(await usageList(env, directory, month, now), { headers: noStore });
	}

	const account = typeof body?.account === 'string' ? body.account : '';
	if (!(await directory.ids()).includes(account)) return text('Not found', 404);
	const usage = await personUsage(env, url, directory, account, now);
	await logSeen(env, { at: now, admin: auth.userId, action: 'usage-seen', account });
	return Response.json(usage, { headers: noStore });
}

async function usageList(
	env: UsageEnv,
	directory: DurableObjectStub<AccountDirectory>,
	month: string,
	now: number
): Promise<UsageList> {
	const current = usageMonth(now);
	// What everyone keeps now, so an account seen today isn't shown as it was last night.
	if (month === current) {
		const [held, items] = await Promise.all([
			directory
				.ids()
				.then((ids) =>
					Promise.all(
						ids.map(async (id): Promise<[string, number]> => [
							id,
							await userStub(env, id).fileBytes()
						])
					)
				),
			workshop(env)?.bytesByAuthor()
		]);
		await directory.setStored(
			'files',
			held.filter(([, bytes]) => bytes > 0),
			now,
			true
		);
		if (items) await directory.setStored('items', items, now, true);
	}
	const [{ months, rows }, days] = await Promise.all([
		directory.usageOfMonth(month),
		everyCallDay(env)
	]);
	const ofMonth = days.filter(({ day }) => day.startsWith(month));
	return {
		month,
		months: [...new Set([current, ...months])].sort().reverse(),
		rows,
		...(ofMonth.length && { callGb: ofMonth.reduce((sum, { gb }) => sum + gb, 0) })
	};
}

async function personUsage(
	env: UsageEnv,
	url: URL,
	directory: DurableObjectStub<AccountDirectory>,
	account: string,
	now: number
): Promise<PersonUsage> {
	const user = userStub(env, account);
	const [kept, files, items, recordings, room, reports, acts] = await Promise.all([
		directory.usageOf(account),
		user.fileBytes(),
		workshop(env)?.bytesOf(account) ?? 0,
		env.RECORDINGS ? ownerUsed(env.RECORDINGS, account) : 0,
		fileRoom(env, url, user),
		reportBox(env).aboutAccount(account),
		reportBox(env).log(account)
	]);
	const byMonth = new Map(kept.map(({ month, numbers }) => [month, numbers]));
	const current = usageMonth(now);
	byMonth.set(current, { ...byMonth.get(current), files, items, recordings });
	return {
		months: usageMonths(now).map((month) => ({
			month,
			numbers: byMonth.get(month) ?? ({} satisfies UsageNumbers)
		})),
		room,
		reports: {
			open: reports.filter(({ status }) => !isClosedStatus(status)).length,
			upheld: upheldReports(acts)
		}
	};
}

/** The reports an admin did something about it for; closing one that broke no rule isn't. */
const upheldReports = (acts: readonly StoredLogLine[]): number =>
	new Set(
		acts
			.filter(({ action, rule }) => action !== 'nothing' && rule !== undefined && rule !== 'asked')
			.map(({ report }) => report)
			.filter((report) => report !== undefined)
	).size;

/** One line a day for each admin and person. */
async function logSeen(env: UsageEnv, line: StoredLogLine): Promise<void> {
	const box = reportBox(env);
	const already = (await box.log(line.account)).some(
		({ action, admin, at }) =>
			action === 'usage-seen' && admin === line.admin && dayOf(at) === dayOf(line.at)
	);
	if (!already) await box.addLog(line);
}
