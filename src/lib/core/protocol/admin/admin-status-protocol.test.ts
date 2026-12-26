import { describe, expect, it } from 'vitest';
import type { ServerCopy } from '#lib/core/protocol/account/admin-copies-protocol.ts';
import { COPY_LATE_MS, copyStatus, serverProblems } from './admin-status-protocol.ts';

const HOUR = 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 22, 18);
const copy = (at: number, failed = 0): ServerCopy => ({
	id: 'copy',
	at,
	reason: 'nightly',
	accounts: 10 - failed,
	items: 0,
	reports: 0,
	games: 0,
	failed
});
const problems = (status: ReturnType<typeof copyStatus>) =>
	serverProblems({
		safetyReports: 0,
		hiddenPosts: 0,
		calls: { audioOnlyGb: 800, stopGb: 950 },
		copies: status
	});

describe('how the nightly copies stand', () => {
	it('is fine while the newest is recent and whole', () => {
		const newest = copy(now - 9 * HOUR);
		const status = copyStatus(newest, newest, now);
		expect(status).toMatchObject({ health: 'ok', lastFull: newest.at });
		expect(problems(status)).toBe(0);
	});

	it('says when some accounts are missing from it, and which copy is the last whole one', () => {
		const full = copy(now - 33 * HOUR);
		const status = copyStatus(copy(now - 9 * HOUR, 2), full, now);
		expect(status).toMatchObject({ health: 'part', newest: { failed: 2 }, lastFull: full.at });
		expect(problems(status)).toBe(1);
	});

	it('says when a night went by with no copy, or there is none at all', () => {
		const old = copy(now - COPY_LATE_MS - 1);
		expect(copyStatus(old, old, now).health).toBe('late');
		expect(copyStatus(undefined, undefined, now)).toEqual({ health: 'late' });
	});
});

it('counts nothing before the status is in, or where there are no copies', () => {
	expect(serverProblems(undefined)).toBe(0);
	expect(
		serverProblems({ safetyReports: 0, hiddenPosts: 0, calls: { audioOnlyGb: 800, stopGb: 950 } })
	).toBe(0);
});
