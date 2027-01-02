import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_LOG_API, type AdminLog } from '../src/lib/core/protocol/admin/act-protocol.ts';
import {
	ADMIN_LOAD_API,
	ADMIN_LOAD_EMAILS_API,
	LOAD_SETTINGS,
	type LoadReport
} from '../src/lib/core/protocol/admin/load-protocol.ts';
import app, { type Env } from './index.ts';
import { checkLoad, LOAD_CRON } from './load-check.ts';
import { PART_STORES } from './load-parts.ts';
import { figuresFrom, spanOf, type LoadAnswer } from './load.ts';
import { ADMIN_EMAIL, Device } from './testing/client.ts';

const NOW = Date.parse('2026-12-27T20:12:30Z');
const withToken = { ...(env as Env), CF_ACCOUNT_ID: 'account', CF_ANALYTICS_TOKEN: 'token' };
const ROOM = PART_STORES.games[0];
const WORKSHOP = PART_STORES.workshop[0];
const speed = (p50: number, p95: number) => ({
	quantiles: { wallTimeP50: p50 * 1000, wallTimeP95: p95 * 1000 }
});

const quiet: LoadAnswer = {
	answers: [
		{
			dimensions: { at: '2026-12-27T20:00:00Z', status: 'success', httpResponseStatus: 200 },
			sum: { requests: 300 }
		}
	],
	speeds: [{ dimensions: { at: '2026-12-27T20:00:00Z' }, ...speed(80, 480) }],
	speed: [speed(80, 480)],
	stores: [
		{ dimensions: { namespaceId: ROOM, status: 'success' }, sum: { requests: 200 } },
		{ dimensions: { namespaceId: ROOM, status: 'clientDisconnected' }, sum: { requests: 20 } },
		{ dimensions: { namespaceId: 'new-one', status: 'success' }, sum: { requests: 5 } }
	],
	games: [speed(77, 373)],
	accounts: [],
	workshop: [],
	status: [],
	other: [speed(5, 10)],
	checks: [{ dimensions: { at: '2026-12-27T20:00:00Z' }, sum: { requests: 10 } }],
	busiest: [{ dimensions: { namespaceId: ROOM }, sum: { requests: 316 } }],
	memory: [
		{ dimensions: { namespaceId: 'another-project' }, max: { memoryUsageBytes: 100e6 } },
		{ dimensions: { namespaceId: WORKSHOP }, max: { memoryUsageBytes: 28.2e6 } }
	],
	monthRequests: [
		{ dimensions: { scriptName: 'the-midnight-saloon' }, sum: { requests: 58_000 } },
		{ dimensions: { scriptName: 'another-project' }, sum: { requests: 7_000_000 } }
	],
	monthWrites: [
		{ dimensions: { namespaceId: 'another-project' }, sum: { rowsWritten: 900 } },
		{ dimensions: { namespaceId: WORKSHOP }, sum: { rowsWritten: 100 } }
	],
	ourStores: [{ dimensions: { namespaceId: WORKSHOP } }]
};
const slow: LoadAnswer = { ...quiet, games: [speed(900, 3400)] };

/** Cloudflare's answer from now on. */
const cloudflare = (answer: LoadAnswer | undefined) =>
	vi
		.spyOn(globalThis, 'fetch')
		.mockImplementation(async () =>
			answer
				? Response.json({ data: { viewer: { accounts: [answer] } }, errors: null })
				: new Response('{}', { status: 500 })
		);

let log: ReturnType<typeof vi.spyOn>;
beforeEach(async () => {
	log = vi.spyOn(console, 'log').mockImplementation(() => {});
	const { keys } = await withToken.SITE!.list();
	for (const { name } of keys) await withToken.SITE!.delete(name);
});
afterEach(() => vi.restoreAllMocks());

describe('the figures', () => {
	it('are cut into whole bars, with none left out', () => {
		const hours = figuresFrom(quiet, spanOf('day', NOW)).bars;
		expect(hours).toHaveLength(24);
		expect(hours[0].at).toBe('2026-12-26T21:00:00Z');
		expect(hours.at(-1)).toEqual({
			at: '2026-12-27T20:00:00Z',
			requests: 300,
			own: 42,
			failed: 0,
			refused: 0,
			slowMs: 480
		});
		const minutes = figuresFrom(quiet, spanOf('hour', NOW)).bars;
		expect([minutes.length, minutes[0].at, minutes.at(-1)!.at]).toEqual([
			12,
			'2026-12-27T19:15:00Z',
			'2026-12-27T20:10:00Z'
		]);
		const days = figuresFrom(quiet, spanOf('month', NOW)).bars;
		expect([days.length, days[0].at, days.at(-1)!.at]).toEqual([30, '2026-11-28', '2026-12-27']);
	});

	it('count only what is our fault as failed', () => {
		const rows = [
			['success', 200],
			['clientDisconnected', 0],
			['success', 503],
			['success', 429],
			['success', 500],
			['scriptThrewException', 500],
			['exceededCpu', 0]
		] as const;
		const answers = rows.map(([status, httpResponseStatus]) => ({
			dimensions: { at: '2026-12-27T20:00:00Z', status, httpResponseStatus },
			sum: { requests: 1 }
		}));
		const bar = figuresFrom({ ...quiet, answers }, spanOf('day', NOW)).bars.at(-1);
		expect(bar).toMatchObject({ requests: 7, failed: 3, refused: 1 });
	});

	it('are put together by part, and tell this app from the rest of the account', () => {
		const { parts, busiest, memory, month } = figuresFrom(quiet, spanOf('day', NOW));
		expect(parts[0]).toEqual({
			part: 'games',
			requests: 220,
			own: 10,
			failed: 0,
			usualMs: 77,
			slowMs: 373
		});
		expect(parts[1]).toMatchObject({ part: 'other', requests: 5, own: 0 });
		expect(busiest).toEqual({ part: 'games', perSecond: 6 });
		expect(memory).toEqual({ part: 'workshop', mb: 28 });
		expect(month).toEqual({
			requests: { all: 7_058_000, app: 58_000 },
			writes: { all: 1000, app: 100 }
		});
	});
});

describe('the check', () => {
	const emails = () =>
		log.mock.calls
			.map(([line]: unknown[]) => String(line))
			.filter((line: string) => line.startsWith('sent '));
	/** An environment whose emails are written to the log. */
	const mailing = {
		...withToken,
		EMAIL_FROM: 'app@example.com',
		EMAIL: {
			send: async ({ to, subject, text }: { to: string; subject: string; text: string }) => {
				console.log(`sent ${to}: ${subject}\n${text}`);
				return { messageId: '1' };
			}
		}
	} as typeof withToken;
	const admins = [withToken.OWNER_EMAILS, withToken.ADMIN_EMAILS]
		.flatMap((list) => list?.split(',') ?? [])
		.filter(Boolean).length;
	const MINUTES = 60_000;

	it('emails every admin once when it starts and once when it is over', async () => {
		cloudflare(slow);
		await checkLoad(mailing, NOW);
		expect(emails()).toHaveLength(admins);
		expect(emails()[0]).toContain('online games are slow');
		expect(emails()[0]).toContain('over 3.4 seconds since 20:12 UTC');
		await checkLoad(mailing, NOW + 5 * MINUTES);
		expect(emails()).toHaveLength(admins);

		cloudflare(undefined);
		vi.spyOn(console, 'error').mockImplementation(() => {});
		for (const later of [10, 15, 20]) await checkLoad(mailing, NOW + later * MINUTES);
		expect(emails()).toHaveLength(admins);

		cloudflare(quiet);
		await checkLoad(mailing, NOW + 25 * MINUTES);
		expect(emails()).toHaveLength(admins);
		await checkLoad(mailing, NOW + 30 * MINUTES);
		expect(emails()).toHaveLength(2 * admins);
		expect(emails().at(-1)).toContain('it’s over, online games were slow');
	});

	it('emails about a month’s allowance once, and says nothing when the next month starts', async () => {
		const writes = [
			{ dimensions: { namespaceId: 'another-project' }, sum: { rowsWritten: 153_000_000 } }
		];
		cloudflare({ ...quiet, monthWrites: writes });
		await checkLoad(mailing, NOW);
		expect(emails()).toHaveLength(admins);
		expect(emails()[0]).toContain('this month’s Cloudflare writes are over the limit');
		expect(emails()[0]).not.toContain('another-project');
		cloudflare(quiet);
		for (const later of [5, 10, 15]) await checkLoad(mailing, NOW + later * MINUTES);
		expect(emails()).toHaveLength(admins);
	});

	it('runs on its own schedule, and emails nobody while emails are off', async () => {
		await withToken.SITE!.put('load-settings', JSON.stringify({ ...LOAD_SETTINGS, on: false }));
		cloudflare(slow);
		const ctx = createExecutionContext();
		await app.scheduled!(
			{ cron: LOAD_CRON, scheduledTime: NOW, noRetry: () => {} } as ScheduledController,
			mailing,
			ctx
		);
		await waitOnExecutionContext(ctx);
		expect(emails()).toEqual([]);
		expect(await withToken.SITE!.get('load-check:1', 'json')).toMatchObject({
			open: [{ kind: 'slow', part: 'games', since: NOW }],
			checkedAt: NOW
		});
	});
});

it('shows the load to admins alone, and logs a change of the warning emails', async () => {
	const other = new Device();
	await other.signIn('someone@example.com');
	const admin = new Device();
	await admin.signIn(ADMIN_EMAIL);
	const settings = { ...LOAD_SETTINGS, slowMs: 5000 };
	expect((await other.post(ADMIN_LOAD_API, { period: 'day' })).status).toBe(404);
	expect((await other.post(ADMIN_LOAD_EMAILS_API, settings)).status).toBe(404);
	expect((await admin.post(ADMIN_LOAD_API, { period: 'year' })).status).toBe(400);

	cloudflare(slow);
	await checkLoad(withToken, NOW);
	expect((await admin.post(ADMIN_LOAD_EMAILS_API, { ...settings, slowMs: 3 })).status).toBe(400);
	expect((await admin.post(ADMIN_LOAD_EMAILS_API, settings)).status).toBe(200);
	const report = (await (await admin.post(ADMIN_LOAD_API, { period: 'day' })).json()) as LoadReport;
	// No token here, so no figures: what is kept is still shown.
	expect(report).toEqual({
		settings,
		warnings: [{ kind: 'slow', part: 'games', slowMs: 3400, since: NOW }],
		checkedAt: NOW
	});
	const { lines } = (await (await admin.post(ADMIN_LOG_API)).json()) as AdminLog;
	expect(lines[0]).toMatchObject({ action: 'load-emails' });
});
