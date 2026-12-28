import { runInDurableObject } from 'cloudflare:test';
import { describe, expect, it, vi } from 'vitest';
import {
	ADMIN_ACT_API,
	ADMIN_LOG_API,
	type AdminLog
} from '../../src/lib/core/protocol/admin/act-protocol.ts';
import {
	ADMIN_CLEAR_SIGN_API,
	ADMIN_PERSON_USAGE_API,
	ADMIN_SIGNS_API,
	ADMIN_USAGE_API,
	NO_ACCOUNT,
	usageMonth,
	type PersonUsage,
	type SignList,
	type UsageList,
	type UsageNumbers
} from '../../src/lib/core/protocol/admin/usage-protocol.ts';
import { directoryStub } from '../account/objects.ts';
import {
	ADMIN_COUNTS_API,
	type AppCounts
} from '../../src/lib/core/protocol/errors/counts-protocol.ts';
import { reportBox } from '../report-box.ts';
import { callSfu } from '../call-host.ts';
import { dayOf } from '../day-totals.ts';
import { ADMIN_EMAIL, Device, openRoom, signedIn, SITE, testEnv } from '../testing/client.ts';
import { countCodeRefused } from './count.ts';
import { countLimited } from './limited.ts';
import { countNight } from './nightly.ts';

const DAY = 24 * 60 * 60 * 1000;
const directory = directoryStub(testEnv)!;

let admin: ReturnType<typeof signedIn> | undefined;
const theAdmin = () => (admin ??= signedIn(ADMIN_EMAIL));

async function numbers(account: string, month = usageMonth(Date.now())): Promise<UsageNumbers> {
	const months = await directory.usageOf(account);
	return months.find((each) => each.month === month)?.numbers ?? {};
}

/** Cloudflare's figures for each day's connections, one answer for every page asked for. */
const figures =
	(byDay: Record<string, [session: string, bytes: number][]>): typeof fetch =>
	async (_url, init) => {
		const { variables } = JSON.parse(String(init?.body)) as {
			variables: { day: string; after: string };
		};
		const sfu = (byDay[variables.day] ?? []).map(([sessionId, egressBytes]) => ({
			dimensions: { sessionId },
			sum: { egressBytes }
		}));
		return Response.json({ data: { viewer: { accounts: [{ sfu }] } } });
	};
const calls = { ...testEnv, CF_ACCOUNT_ID: 'ours', CF_ANALYTICS_TOKEN: 'reads' };

describe('what an account uses', () => {
	it('counts the emails it is sent, wrong passwords for it and its limits, not a stranger’s', async () => {
		const person = await signedIn('used@example.com');
		const before = (await numbers(person.id)).emails ?? 0;
		await new Device().askCode('used@example.com');
		for (const email of ['used@example.com', 'nobody-used@example.com'])
			await new Device().post('/api/auth/password', { email, password: 'not the one' });
		await vi.waitFor(async () =>
			expect(await numbers(person.id)).toMatchObject({ emails: before + 1, refused: 1 })
		);

		const asked = new Request(`${SITE}/api/share`, { headers: { Cookie: person.cookie! } });
		for (let i = 0; i < 3; i++) countLimited(asked, testEnv, 20);
		countLimited(new Request(`${SITE}/api/share`), testEnv, 20);
		await vi.waitFor(async () => expect(await numbers(person.id)).toMatchObject({ limited: 3 }));
	});

	it('counts a room once for its host, or for hosts with no account', async () => {
		const before = (await numbers(NO_ACCOUNT)).rooms ?? 0;
		await openRoom();
		await vi.waitFor(async () => expect((await numbers(NO_ACCOUNT)).rooms).toBe(before + 1));
	});

	it("knows whose room a device's connection to our call service is in", async () => {
		const host = await signedIn('used-caller@example.com');
		const { code } = await openRoom(host);
		vi.stubGlobal('fetch', async () => Response.json({ sessionId: 'theirs' }));
		const env = { ...testEnv, REALTIME_APP_ID: 'app', REALTIME_APP_SECRET: 'secret' };
		await runInDurableObject(testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code)), (_room, ctx) =>
			callSfu({ ctx, env })!.newSession()
		);
		vi.unstubAllGlobals();
		// Noted a moment later. A day counts once, so each try is another.
		let day = Date.UTC(2030, 0, 1);
		await vi.waitFor(async () => {
			await directory.countDay(dayOf((day += DAY)), [['theirs', 1e9]]);
			expect((await numbers(host.id, '2030-01')).calls).toBe(1e9);
		});
		await vi.waitFor(async () => expect((await numbers(host.id)).rooms).toBe(1));
	});

	it('goes with the account, and nothing is counted for one that is gone', async () => {
		const person = await signedIn('used-gone@example.com');
		await directory.addUsage(person.id, 'rooms', 2, Date.now());
		expect((await numbers(person.id)).rooms).toBe(2);
		expect((await person.delete('/api/account')).status).toBe(200);
		await directory.addUsage(person.id, 'rooms', 1, Date.now());
		expect(await directory.usageOf(person.id)).toEqual([]);
	});

	it('is in the copy of their data', async () => {
		const person = await signedIn('used-export@example.com');
		await directory.addUsage(person.id, 'rooms', 4, Date.now());
		const copy = (await (await person.get('/api/account/export')).json()) as {
			usage: { month: string; numbers: UsageNumbers }[];
		};
		expect(copy.usage.at(-1)?.numbers.rooms).toBe(4);
	});
});

describe('every night', () => {
	it('adds each day’s call data to the host once, and catches up on nights that failed', async () => {
		const host = await signedIn('used-host@example.com');
		// Days nothing else here counts, and in one month whenever the test runs.
		const start = Date.UTC(2031, 4, 10, 4);
		const day = (n: number) => dayOf(start + n * DAY);
		await directory.noteCall('one', host.id, start);
		await directory.noteCall('two', host.id, start + 60_000);
		await directory.noteCall('guest', NO_ACCOUNT, start);

		const first = figures({
			[day(0)]: [
				['one', 5e9],
				['two', 1e9],
				['guest', 2e9],
				['other-app', 9e9]
			]
		});
		await countNight(calls, start + DAY, first);
		await countNight(calls, start + DAY, first);
		expect((await numbers(host.id, '2031-05')).calls).toBe(6e9);
		expect((await numbers(NO_ACCOUNT, '2031-05')).calls).toBe(2e9);

		// Still open the next day. One night Cloudflare can't be read, and the next has both days.
		const failing: typeof fetch = async () => new Response('no', { status: 500 });
		await countNight(calls, start + 2 * DAY, failing);
		expect(await directory.countedDay()).toBe(day(0));
		await countNight(
			calls,
			start + 3 * DAY,
			figures({ [day(1)]: [['one', 1e9]], [day(2)]: [['one', 1e9]] })
		);
		expect(await directory.countedDay()).toBe(day(2));
		// It was forgotten once a whole day after it began was counted.
		expect((await numbers(host.id, '2031-05')).calls).toBe(7e9);
	});

	it('forgets a connection after five days', async () => {
		const host = await signedIn('used-forgets@example.com');
		const start = Date.UTC(2032, 0, 1);
		const held = async (session: string, day: number) => {
			await directory.countDay(dayOf(start + day * DAY), [[session, 1e9]]);
			return (await numbers(host.id, '2032-01')).calls ?? 0;
		};
		await directory.noteCall('old', host.id, start + DAY);
		await directory.noteCall('new', host.id, start + 7 * DAY + 1);
		expect(await held('old', 0)).toBe(0);
		expect(await held('new', 1)).toBe(1e9);
		await directory.tidyUsage(start + 12 * DAY + 2);
		expect(await held('new', 2)).toBe(1e9);
	});

	it('keeps six months, and takes over what files held', async () => {
		const person = await signedIn('used-old@example.com');
		const at = (month: number) => Date.UTC(2041, month, 15);
		for (const month of [0, 1, 6]) await directory.addUsage(person.id, 'rooms', 1, at(month));
		await directory.setStored('files', [[person.id, 100]], at(5));
		await directory.tidyUsage(at(6));
		const kept = (await directory.usageOf(person.id)).filter(({ month }) => month >= '2041');
		expect(kept).toEqual([
			{ month: '2041-02', numbers: { rooms: 1 } },
			{ month: '2041-06', numbers: { files: 100 } },
			{ month: '2041-07', numbers: { files: 100, rooms: 1 } }
		]);
	});
});

describe('the admins’ usage', () => {
	it('is there for nobody else', async () => {
		const person = await signedIn('used-visitor@example.com');
		for (const visitor of [new Device(), person])
			for (const path of [
				ADMIN_USAGE_API,
				ADMIN_PERSON_USAGE_API,
				ADMIN_SIGNS_API,
				ADMIN_CLEAR_SIGN_API
			])
				expect((await visitor.post(path, { account: person.id })).status).toBe(404);
	});

	it('lists every account’s numbers, and logs who opened one person’s once a day', async () => {
		const person = await signedIn('used-listed@example.com');
		await directory.addUsage(person.id, 'helper', 7, Date.now());
		const device = await theAdmin();
		const list = (await (await device.post(ADMIN_USAGE_API)).json()) as UsageList;
		expect(list.month).toBe(usageMonth(Date.now()));
		expect(list.months[0]).toBeDefined();
		expect(list.rows).toContainEqual({
			account: person.id,
			numbers: expect.objectContaining({ helper: 7 }) as UsageNumbers
		});
		expect(JSON.stringify(list)).not.toContain('@example.com');

		for (let i = 0; i < 2; i++) {
			const answer = await device.post(ADMIN_PERSON_USAGE_API, { account: person.id });
			const usage = (await answer.json()) as PersonUsage;
			expect(usage.months).toHaveLength(6);
			expect(usage.months.at(-1)?.numbers).toMatchObject({ helper: 7, files: 0 });
			expect(usage.months.at(-1)).toMatchObject({ record: { open: 0, upheld: 0 }, signs: [] });
		}
		const { lines } = (await (await device.post(ADMIN_LOG_API)).json()) as AdminLog;
		const seen = lines.filter((line) => line.account === person.id);
		expect(seen.map(({ action }) => action)).toEqual(['usage-seen']);
		expect((await device.post(ADMIN_PERSON_USAGE_API, { account: 'no-such' })).status).toBe(404);
	});
});

describe('what is worth a look', () => {
	const signs = async (account: string) => {
		const answer = await (await theAdmin()).post(ADMIN_SIGNS_API);
		return ((await answer.json()) as SignList).signs.filter((sign) => sign.account === account);
	};
	const month = usageMonth(Date.now());
	const looksFine = async (account: string, sign: string) =>
		expect(
			(await (await theAdmin()).post(ADMIN_CLEAR_SIGN_API, { account, month, sign })).status
		).toBe(204);

	it('goes away once it looks fine, and comes back when it grows a lot', async () => {
		const person = await signedIn('used-signs@example.com', 'UsedSigns');
		await directory.addUsage(person.id, 'refused', 11, Date.now());
		const sign = { account: person.id, name: 'UsedSigns', month, sign: 'refused', amount: 11 };
		expect(await signs(person.id)).toEqual([sign]);
		await looksFine(person.id, 'refused');
		expect(await signs(person.id)).toEqual([]);
		await directory.addUsage(person.id, 'refused', 11, Date.now());
		expect(await signs(person.id)).toEqual([]);
		await directory.addUsage(person.id, 'refused', 1, Date.now());
		expect(await signs(person.id)).toEqual([{ ...sign, amount: 23 }]);

		// Only the sign and how much there was is kept with the numbers; who said so is in the log.
		expect(await numbers(person.id)).toMatchObject({ 'cleared-refused': 11 });
		const { lines } = (await (await (await theAdmin()).post(ADMIN_LOG_API)).json()) as AdminLog;
		const cleared = lines.filter((line) => line.account === person.id);
		expect(cleared.map(({ action }) => action)).toEqual(['usage-cleared']);
	});

	it('counts the people who reported someone, and leaves out reports that broke no rule', async () => {
		const [target, ...senders] = await Promise.all(
			['target', 'one', 'two', 'three'].map((name) =>
				signedIn(`used-${name}@example.com`, `Used${name}`)
			)
		);
		const report = async (from: Device) => {
			const sent = await from.post('/api/reports', {
				kind: 'removal',
				title: 'Rude',
				body: 'They were rude.',
				rule: 'harassment',
				about: { kind: 'account', id: 'usedtarget', name: 'Usedtarget' }
			});
			return ((await sent.json()) as { id: number }).id;
		};
		// The same person twice is one.
		await report(senders[0]);
		const ids = await Promise.all(senders.slice(0, 2).map(report));
		expect(await signs(target.id)).toEqual([]);
		ids.push(await report(senders[2]));
		expect(await signs(target.id)).toMatchObject([
			{ sign: 'reported', amount: 3, open: 4, upheld: 0 }
		]);

		const act = async (body: object) =>
			expect((await (await theAdmin()).post(ADMIN_ACT_API, body)).status).toBe(200);
		const why = { rule: 'harassment', reason: 'Rude.' };
		await act({ action: 'clear-profile', account: target.id, report: ids[1], ...why });
		expect(await signs(target.id)).toMatchObject([{ amount: 3, open: 3, upheld: 1 }]);
		await act({ action: 'nothing', report: ids[2] });
		expect(await signs(target.id)).toEqual([]);
	});

	it('counts items an admin took down, each once', async () => {
		const maker = await signedIn('used-maker@example.com', 'UsedMaker');
		const at = Date.now();
		const line = { at, admin: 'an-admin', account: maker.id } as const;
		const box = reportBox(testEnv);
		await box.addLog({ ...line, action: 'item-hidden', item: 'first' });
		await box.addLog({ ...line, action: 'item-removed', item: 'first' });
		await box.addLog({ ...line, action: 'item-picked', item: 'third' });
		expect(await signs(maker.id)).toEqual([]);
		await box.addLog({ ...line, action: 'item-removed', item: 'second' });
		expect(await signs(maker.id)).toMatchObject([{ sign: 'taken-down', amount: 2 }]);
	});

	it('leaves out an account an admin closed, until it is opened again', async () => {
		const person = await signedIn('used-closed@example.com', 'UsedClosed');
		await directory.addUsage(person.id, 'limited', 21, Date.now());
		await directory.close('account', person.id, Date.now() + DAY);
		expect(await signs(person.id)).toEqual([]);
		await directory.endClosing('account', person.id);
		expect(await signs(person.id)).toMatchObject([{ sign: 'limited', amount: 21 }]);
	});

	it('is never about hosts with no account, together', async () => {
		await directory.addUsage(NO_ACCOUNT, 'limited', 500, Date.now());
		expect(await signs(NO_ACCOUNT)).toEqual([]);
	});
});

it('counts sign-in codes refused for the whole app, by day', async () => {
	for (let i = 0; i < 3; i++) countCodeRefused(testEnv, 20);
	await vi.waitFor(async () => {
		const answer = await (await theAdmin()).post(ADMIN_COUNTS_API, { days: 7 });
		const { days } = (await answer.json()) as AppCounts;
		expect(days.at(-1)).toMatchObject({ day: dayOf(Date.now()), refused: 3 });
	});
});
