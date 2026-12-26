import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';
import {
	ADMIN_CALL_DAYS_API,
	type CallDays
} from '../src/lib/core/protocol/admin/call-days-protocol.ts';
import { keepCallDays } from './call-days.ts';
import type { GameLedgerEnv } from './game-ledger.ts';
import { ADMIN_EMAIL, Device } from './testing/client.ts';

const NOW = Date.parse('2026-12-23T04:17:00Z');
const withToken = {
	...(env as GameLedgerEnv),
	CF_ACCOUNT_ID: 'account',
	CF_ANALYTICS_TOKEN: 'token'
};

/** Cloudflare's answer: each day's bytes from the SFU and from TURN. */
const answer = (sfu: Record<string, number>, turn: Record<string, number> = {}) => {
	const groups = (days: Record<string, number>) =>
		Object.entries(days).map(([date, egressBytes]) => ({
			dimensions: { date },
			sum: { egressBytes }
		}));
	const accounts = [{ sfu: groups(sfu), turn: groups(turn) }];
	return vi
		.spyOn(globalThis, 'fetch')
		.mockImplementation(async () =>
			Response.json({ data: { viewer: { accounts } }, errors: null })
		);
};

afterEach(() => vi.restoreAllMocks());

it('keeps each day of call data after Cloudflare drops it, for admins only', async () => {
	const asked = answer({ '2026-12-17': 2e9, '2026-12-22': 1e9 }, { '2026-12-22': 5e8 });
	await keepCallDays(withToken, NOW);
	const { variables } = JSON.parse(String(asked.mock.calls[0][1]?.body));
	expect(variables).toEqual({ account: 'account', from: '2026-11-23', to: '2026-12-23' });

	// Later the first day is gone, one is counted lower, and today has grown.
	answer({ '2026-12-22': 1e9, '2026-12-23': 3e9 });
	await keepCallDays(withToken, NOW);
	// An answer that can't be read changes nothing.
	vi.spyOn(console, 'error').mockImplementation(() => {});
	vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('', { status: 500 }));
	expect(await keepCallDays(withToken, NOW)).toEqual([]);
	vi.restoreAllMocks();

	const admin = new Device();
	await admin.signIn(ADMIN_EMAIL);
	const { days } = (await (await admin.post(ADMIN_CALL_DAYS_API)).json()) as CallDays;
	expect(days).toEqual([
		{ day: '2026-12-17', gb: 2 },
		{ day: '2026-12-22', gb: 1.5 },
		{ day: '2026-12-23', gb: 3 }
	]);

	const other = new Device();
	expect((await other.post(ADMIN_CALL_DAYS_API)).status).toBe(404);
	await other.signIn('someone@example.com');
	expect((await other.post(ADMIN_CALL_DAYS_API)).status).toBe(404);
});
