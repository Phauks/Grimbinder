/** What each account used, for admins (core/protocol/admin/usage-protocol.ts). */
import type { StoredLogLine } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import {
	ADMIN_CLEAR_SIGN_API,
	ADMIN_PERSON_USAGE_API,
	ADMIN_SIGNS_API,
	ADMIN_USAGE_API,
	monthSpan,
	NO_ACCOUNT,
	signMonths,
	usageMonth,
	usageMonths,
	type AccountSign,
	type MonthRecord,
	type PersonUsage,
	type SignList,
	type SignRow,
	type UsageList,
	type UsageNumbers
} from '../../src/lib/core/protocol/admin/usage-protocol.ts';
import { NO_RECORD, signsOf } from '../../src/lib/core/protocol/admin/usage-signs.ts';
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

type Asked = { env: UsageEnv; url: URL; directory: Directory; admin: string; now: number };
type Directory = DurableObjectStub<AccountDirectory>;

const ROUTES: Record<string, (asked: Asked, body: Record<string, unknown>) => Promise<Response>> = {
	[ADMIN_USAGE_API]: async ({ env, directory, now }, { month }) =>
		json(await usageList(env, directory, monthAsked(month, now) ?? usageMonth(now), now)),
	[ADMIN_SIGNS_API]: async ({ env, directory, now }) =>
		json({ signs: await signList(env, directory, now) } satisfies SignList),
	[ADMIN_PERSON_USAGE_API]: async ({ env, url, directory, admin, now }, body) => {
		const account = await accountAsked(directory, body);
		if (!account) return text('Not found', 404);
		const usage = await personUsage(env, url, directory, account, now);
		await logSeen(env, { at: now, admin, action: 'usage-seen', account });
		return json(usage);
	},
	[ADMIN_CLEAR_SIGN_API]: async ({ env, directory, admin, now }, body) => {
		const account = await accountAsked(directory, body);
		const month = monthAsked(body.month, now);
		if (!account || !month) return text('Not found', 404);
		const rows = await monthRows(env, directory, month);
		const sign = rows
			.find((row) => row.account === account)
			?.signs.find((each) => each.sign === body.sign);
		// Another admin may have cleared it a moment ago.
		if (sign) {
			await directory.clearSign(month, account, sign);
			await reportBox(env).addLog({ at: now, admin, action: 'usage-cleared', account });
		}
		return new Response(null, { status: 204, headers: noStore });
	}
};

const json = (body: unknown) => Response.json(body, { headers: noStore });
const monthAsked = (month: unknown, now: number) => usageMonths(now).find((each) => each === month);

async function accountAsked(
	directory: Directory,
	{ account }: Record<string, unknown>
): Promise<string | undefined> {
	return (await directory.ids()).find((id) => id === account);
}

/** Undefined for other paths. */
export async function handleAdminUsage(
	request: Request,
	env: UsageEnv,
	url: URL
): Promise<Response | undefined> {
	const route = Object.hasOwn(ROUTES, url.pathname) ? ROUTES[url.pathname] : undefined;
	if (!route) return undefined;
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);
	const directory = directoryStub(env);
	if (!directory) return text('Not found', 404);
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	return route({ env, url, directory, admin: auth.userId, now: Date.now() }, body ?? {});
}

interface MonthRow {
	account: string;
	numbers: UsageNumbers;
	record: MonthRecord;
	signs: AccountSign[];
}

/** Everyone with numbers in a month, or a sign without any; nobody answers for `NO_ACCOUNT`. */
async function monthRows(env: UsageEnv, directory: Directory, month: string): Promise<MonthRow[]> {
	const [{ rows }, records, ids] = await Promise.all([
		directory.usageOfMonth(month),
		reportBox(env).recordsBetween(...monthSpan(month)),
		directory.ids()
	]);
	const numbers = new Map(rows.map((row) => [row.account, row.numbers]));
	const recordOf = new Map(records.map((record) => [record.account, record]));
	return [...new Set([...numbers.keys(), ...ids.filter((id) => recordOf.has(id))])]
		.map((account) => {
			const its = {
				numbers: numbers.get(account) ?? {},
				record: recordOf.get(account) ?? NO_RECORD
			};
			const signs = account === NO_ACCOUNT ? [] : signsOf(its.numbers, its.record);
			return { account, ...its, signs };
		})
		.filter(({ account, signs }) => numbers.has(account) || signs.length > 0);
}

async function signList(env: UsageEnv, directory: Directory, now: number): Promise<SignRow[]> {
	const months = await Promise.all(
		signMonths(now).map(async (month) =>
			(await monthRows(env, directory, month)).flatMap(({ account, record, signs }) =>
				signs.map((sign): SignRow => {
					const { open, upheld } = record;
					return { account, month, ...sign, ...(sign.sign === 'reported' && { open, upheld }) };
				})
			)
		)
	);
	// One an admin closed (account/closed.ts) has been dealt with, and is back if it's opened again.
	const closed = new Set((await directory.closing()).map(({ id }) => id));
	const signs = months.flat().filter(({ account }) => !closed.has(account));
	const names = new Map(
		await Promise.all(
			[...new Set(signs.map(({ account }) => account))].map(
				async (id) => [id, (await userStub(env, id).profile())?.username] as const
			)
		)
	);
	return signs.map((sign) => {
		const name = names.get(sign.account);
		return name ? { ...sign, name } : sign;
	});
}

async function usageList(
	env: UsageEnv,
	directory: Directory,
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
	const [{ months }, rows, days] = await Promise.all([
		directory.usageOfMonth(month),
		monthRows(env, directory, month),
		everyCallDay(env)
	]);
	const ofMonth = days.filter(({ day }) => day.startsWith(month));
	return {
		month,
		months: [...new Set([current, ...months])].sort().reverse(),
		rows: rows.map(({ account, numbers, signs }) => ({
			account,
			numbers,
			...(signs.length && { signs: signs.map(({ sign }) => sign) })
		})),
		...(ofMonth.length && { callGb: ofMonth.reduce((sum, { gb }) => sum + gb, 0) })
	};
}

async function personUsage(
	env: UsageEnv,
	url: URL,
	directory: Directory,
	account: string,
	now: number
): Promise<PersonUsage> {
	const user = userStub(env, account);
	const months = usageMonths(now);
	const [kept, files, items, recordings, room, records] = await Promise.all([
		directory.usageOf(account),
		user.fileBytes(),
		workshop(env)?.bytesOf(account) ?? 0,
		env.RECORDINGS ? ownerUsed(env.RECORDINGS, account) : 0,
		fileRoom(env, url, user),
		Promise.all(months.map((month) => reportBox(env).recordsBetween(...monthSpan(month))))
	]);
	const byMonth = new Map(kept.map(({ month, numbers }) => [month, numbers]));
	const current = usageMonth(now);
	byMonth.set(current, { ...byMonth.get(current), files, items, recordings });
	return {
		months: months.map((month, i) => {
			const numbers = byMonth.get(month) ?? {};
			const record = records[i].find((each) => each.account === account) ?? NO_RECORD;
			return { month, numbers, record, signs: signsOf(numbers, record) };
		}),
		room
	};
}

/** One line a day for each admin and person. */
async function logSeen(env: UsageEnv, line: StoredLogLine): Promise<void> {
	const box = reportBox(env);
	const already = (await box.log(line.account)).some(
		({ action, admin, at }) =>
			action === 'usage-seen' && admin === line.admin && dayOf(at) === dayOf(line.at)
	);
	if (!already) await box.addLog(line);
}
