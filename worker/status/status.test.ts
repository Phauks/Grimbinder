import { env } from 'cloudflare:test';
import { describe, expect, it, vi } from 'vitest';
import { SITE_URL } from '../../src/lib/core/brand.ts';
import {
	MAINTENANCE_HEADER,
	maintenanceAt,
	readPlan,
	toHeader
} from '../../src/lib/core/maintenance/maintenance.ts';
import { HEALTH_API, healthPath } from '../../src/lib/core/status/health.ts';
import {
	afterCheck,
	changeProblem,
	DAY,
	HOUR,
	MINUTE,
	STATUS_PARTS,
	type StatusPart,
	type StatusRecord
} from '../../src/lib/core/status/status.ts';
import { Device } from '../testing/client.ts';
import { checkSite } from './check.ts';
import { dayStarts } from './days.ts';
import status, { type StatusEnv } from './index.ts';
import { statusPage } from './page.ts';

const testEnv = env as unknown as StatusEnv;

/** A site whose parts answer, but for `down`; `asked` holds every address asked. */
function site(down: string[] = [], headers: Record<string, string> = {}) {
	const asked: string[] = [];
	const asks = async (url: string) => {
		const path = url.slice(SITE_URL.length);
		asked.push(path);
		if (down.includes(path)) return new Response('no', { status: 503, headers });
		const type = path === '/' ? 'text/html' : 'application/json';
		return new Response('ok', { headers: { 'Content-Type': type, ...headers } });
	};
	return { asked, asks, againAfter: 0 };
}

const ZONE = 'America/New_York';
const START = Date.UTC(2026, 11, 20, 17);
/** Checks a minute apart, each failing what its turn in `failed` says. */
const record = (failed: StatusPart[][], maintenance?: { message?: string }) =>
	failed.reduce<StatusRecord | undefined>(
		(before, each, n) => afterCheck(before, { at: START + n * MINUTE, failed: each, maintenance }),
		undefined
	)!;
const minutes = (count: number, failed: StatusPart[] = []) =>
	Array.from({ length: count }, () => failed);
const page = (of: StatusRecord | undefined, at = of?.checkedAt ?? START) =>
	statusPage(of, at, ZONE, 'n');

describe('a check', () => {
	it('asks for the website and each part of the server', async () => {
		const ok = site();
		expect(await checkSite(1, ok)).toEqual({ at: 1, failed: [], maintenance: undefined });
		expect(ok.asked.sort()).toEqual([
			'/',
			HEALTH_API,
			healthPath('accounts'),
			healthPath('calls'),
			healthPath('rooms')
		]);
	});

	it('asks what failed once more before it counts', async () => {
		const broken = site([healthPath('rooms')]);
		expect((await checkSite(1, broken)).failed).toEqual(['rooms']);
		expect(broken.asked.filter((path) => path === healthPath('rooms'))).toHaveLength(2);
	});

	it('hears that the site is closed on purpose, but not from the backup page', async () => {
		const headers = {
			[MAINTENANCE_HEADER]: toHeader(maintenanceAt(readPlan('{"message":"Moving"}')!, 5))
		};
		expect((await checkSite(1, site([], headers))).maintenance).toEqual({ message: 'Moving' });
		const all = ['/', HEALTH_API, ...(['accounts', 'rooms', 'calls'] as const).map(healthPath)];
		const answer = await checkSite(1, site(all, headers));
		expect(answer).toEqual({ at: 1, maintenance: null, failed: [...STATUS_PARTS] });
	});
});

it('says of itself whether each part of the server works', async () => {
	const device = new Device();
	for (const part of ['accounts', 'rooms', 'calls'] as const) {
		expect((await device.get(healthPath(part))).status).toBe(200);
	}
	expect((await device.get(`${HEALTH_API}/nothing`)).status).toBe(404);
});

describe('the days', () => {
	it("start at the reader's midnight, also where the clocks changed", () => {
		// Clocks there went back on November 1, 2026.
		const starts = dayStarts(Date.UTC(2026, 10, 3, 4, 30), ZONE, 3);
		expect(starts.map((at) => new Date(at).toISOString())).toEqual([
			'2026-10-31T04:00:00.000Z',
			'2026-11-01T04:00:00.000Z',
			'2026-11-02T05:00:00.000Z'
		]);
	});
});

describe('the page', () => {
	it('says when everything works', () => {
		const html = page(record(minutes(10)));
		expect(html).toContain('<h1>Everything is working</h1>');
		expect(html).toContain('Checked at 12:09 PM EST.');
		expect(html).toContain('Nothing has gone wrong since we started checking on December 20.');
		expect(html).not.toContain("What's happening");
	});

	it('says what is down and since when', () => {
		const html = page(record([...minutes(5), ...minutes(5, ['rooms'])]));
		expect(html).toContain('<h1>Online games are down</h1>');
		expect(html).toMatch(/12:05 PM<\/time><p>Our checks can't reach online games\./);
	});

	it('lists a problem once it is over', () => {
		const html = page(record([...minutes(5), ...minutes(42, ['calls']), ...minutes(5)]));
		expect(html).toContain('<h3>Voice and video calls were down</h3>');
		expect(html).toContain(
			'December 20, 12:05 PM to 12:47 PM · <span class="whole">42 minutes</span>'
		);
	});

	it('tells what an admin wrote, in its title and among the steps', () => {
		const over = record([...minutes(5), ...minutes(5, ['calls']), ...minutes(5)]);
		const problem = over.problems[0].from;
		const told = changeProblem(over, { problem, title: 'No <b>sound', note: 'Our fault.' }, START)!;
		expect(page(told)).toContain('<h3>No &#60;b&#62;sound</h3>');
		expect(page(told)).toContain('<p>Our fault.</p>');
	});

	it('never lets a message in as code', () => {
		const html = page(record(minutes(3), { message: '<script>alert(1)</script>' }));
		expect(html).toContain("<h1>We're down for maintenance</h1>");
		expect(html).toContain('&#60;script&#62;');
	});

	describe('a day of one part', () => {
		/** What its bar opens. */
		const day = (html: string, part: StatusPart, name: string) => {
			const bar = html.match(
				new RegExp(`id="${part}-\\d+"[^>]*title="(${name}: [^"]*)"[^>]*data-about="([^"]+)"`)
			)!;
			const about = html.split(`<template id="${bar[2]}">`)[1].split('</template>')[0];
			return { name: bar[1], about: about.replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ') };
		};

		it('says how long that part was down, and only what happened to it', () => {
			const html = page(
				record([
					...minutes(5),
					...minutes(5, ['calls', 'rooms']),
					...minutes(37, ['calls']),
					...minutes(53)
				])
			);
			const calls = day(html, 'calls', 'December 20');
			expect(calls.name).toBe('December 20: Down for 42 minutes');
			expect(calls.about).toMatch(/57\.\d\d%/);
			expect(calls.about).toContain('Voice and video calls were down');
			expect(calls.about).toContain('We started checking at 12:00 PM.');
			expect(calls.about).not.toContain('nline games');
			const site = day(html, 'site', 'December 20');
			expect(site.name).toBe('December 20: Working as of 1:39 PM');
			expect(site.about).not.toContain('down');
		});

		it('says when nothing went wrong, and when nobody was checking', () => {
			const html = page({ ...record(minutes(5)), checkedAt: START + 2 * DAY }, START + 2 * DAY);
			expect(day(html, 'site', 'December 21')).toEqual({
				name: 'December 21: Working all day',
				about: expect.stringContaining('Nothing went wrong.')
			});
			expect(day(html, 'site', 'December 19')).toEqual({
				name: 'December 19: Not checked',
				about: expect.stringContaining("We weren't checking yet.")
			});
		});

		it('tells a problem past midnight on both days', () => {
			const night = record(minutes(3));
			const from = START + 11 * HOUR;
			const down = [{ part: 'rooms' as const, from, to: from + 2 * HOUR }];
			const html = page(
				{ ...night, checkedAt: START + DAY, problems: [{ from, to: from + 2 * HOUR, down }] },
				START + DAY
			);
			for (const date of ['December 20', 'December 21']) {
				expect(day(html, 'rooms', date).name).toBe(`${date}: Down for 1 hour`);
				expect(day(html, 'rooms', date).about).toContain('Online games were down');
			}
		});
	});

	it("doesn't call it working when the checks have stopped", () => {
		const old = record(minutes(10));
		const html = page(old, old.checkedAt + 6 * MINUTE);
		expect(html).toContain("<h1>We can't tell right now</h1>");
		expect(html).not.toContain('</svg>Working<');
		expect(page(undefined)).toContain("Our checks haven't started yet.");
	});
});

it('checks each minute and shows what it found', async () => {
	const { asks } = site();
	const spy = vi
		.spyOn(globalThis, 'fetch')
		.mockImplementation((input) => asks(String(input)) as Promise<Response>);
	await status.scheduled({} as ScheduledController, testEnv);
	spy.mockRestore();
	const ask = (path: string) =>
		status.fetch(
			new Request(`https://status.example.com${path}`) as Parameters<typeof status.fetch>[0],
			testEnv
		);
	const answer = await ask('/');
	expect(answer.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
	expect(await answer.text()).toContain('<h1>Everything is working</h1>');
	expect((await ask('/400.woff2')).headers.get('Content-Type')).toBe('font/woff2');
	expect((await ask('/anything')).status).toBe(404);
});
