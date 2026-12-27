import { afterEach, expect, it, vi } from 'vitest';
import {
	COUNT_DAYS,
	type AppCount,
	type AppCounts,
	type CountPeriod
} from '../src/lib/core/protocol/errors/counts-protocol.ts';
import { ADMIN_EMAIL, Device } from './testing/client.ts';

const OLD = 'aaaaaaa';
const NEW = 'bbbbbbb';
const DAY = 24 * 60 * 60 * 1000;
const crash: AppCount['error'] = {
	area: 'grimoire',
	name: 'TypeError',
	place: 'src/lib/features/grimoire/Board.svelte:212',
	handled: false
};

const admin = new Device();
const add = async (count: AppCount, device = new Device()) =>
	(await device.post('/api/counts', count)).status;
const read = async (days: CountPeriod = 30): Promise<AppCounts> =>
	(await admin.post('/api/admin/counts', { days })).json();

afterEach(() => vi.useRealTimers());

it('counts games and errors by version, for admins only', async () => {
	await admin.signIn(ADMIN_EMAIL);
	const start = Date.now();
	vi.useFakeTimers({ toFake: ['Date'], now: start });
	for (let i = 0; i < 3; i++) expect(await add({ kind: 'game-started', build: OLD })).toBe(204);
	await add({ kind: 'error', build: OLD, error: crash });
	vi.setSystemTime(start + DAY);
	await add({ kind: 'game-joined', build: NEW });
	await add({ kind: 'error', build: NEW, error: crash });
	await add({ kind: 'error', build: NEW, error: { ...crash!, name: 'RangeError', place: '' } });

	const day = (at: number) => new Date(at).toISOString().slice(0, 10);
	const totals = [
		{ day: day(start), started: 3, joined: 0, errors: 1, refused: 0 },
		{ day: day(start + DAY), started: 0, joined: 1, errors: 2, refused: 0 }
	];
	expect(await read()).toEqual({
		days: totals,
		versions: [
			{ build: NEW, since: day(start + DAY), started: 0, joined: 1, errors: 2 },
			{ build: OLD, since: day(start), started: 3, joined: 0, errors: 1 }
		],
		errors: [
			{ ...crash, count: 2, build: NEW, last: day(start + DAY) },
			{ ...crash, name: 'RangeError', place: '', count: 1, build: NEW, last: day(start + DAY) }
		]
	});

	// Each day goes after COUNT_DAYS, the newer one a day later.
	vi.setSystemTime(start + COUNT_DAYS * DAY);
	expect((await read(90)).versions.map((v) => v.build)).toEqual([NEW]);
	vi.setSystemTime(start + (COUNT_DAYS + 1) * DAY);
	expect(await read(90)).toEqual({ days: [], versions: [], errors: [] });
	// The day's totals stay (Trevor, 2026-12-23: "keep for good").
	expect((await read(365)).days).toEqual(totals);
	vi.setSystemTime(start + 3 * 365 * DAY);
	await admin.signIn(ADMIN_EMAIL);
	expect((await read(365)).days).toEqual([]);
	expect(await read('all')).toEqual({ days: totals, versions: [], errors: [] });

	const other = new Device();
	expect((await other.post('/api/admin/counts', { days: 30 })).status).toBe(404);
	await other.signIn('someone@example.com');
	expect((await other.post('/api/admin/counts', { days: 30 })).status).toBe(404);
	expect((await admin.post('/api/admin/counts', { days: 31 })).status).toBe(400);
});

it('refuses anything that could say more than a count', async () => {
	const device = new Device();
	const build = OLD;
	for (const count of [
		{ kind: 'page-view', build },
		{ kind: 'game-started', build: 'not a commit' },
		{ kind: 'error', build },
		{ kind: 'error', build, error: { ...crash, name: 'Sam is the Imp' } },
		{ kind: 'error', build, error: { ...crash, area: '/join/482913' } },
		{ kind: 'error', build, error: { ...crash, place: 'https://example.com/#secret' } }
	]) {
		expect((await device.post('/api/counts', count)).status).toBe(400);
	}
	const count = { kind: 'game-started', build };
	expect((await device.post('/api/counts', count, { Origin: 'https://example.com' })).status).toBe(
		403
	);
	expect((await device.get('/api/counts')).status).toBe(405);
});

it('limits how many counts one address sends', async () => {
	const device = new Device();
	const statuses: number[] = [];
	// The limit counts by the clock's minute: when one turns part way, the 60 start again.
	for (let i = 0; i < 121 && statuses.at(-1) !== 429; i++) {
		statuses.push(await add({ kind: 'game-started', build: OLD }, device));
	}
	expect(statuses.slice(0, 60)).toEqual(Array(60).fill(204));
	expect(statuses.at(-1)).toBe(429);
});
