import { flushSync } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import type { AccountUser } from './account-protocol.ts';

const api = vi.hoisted(() => ({ session: vi.fn(), setAdult: vi.fn() }));
vi.mock('./account-api.ts', () => ({ accountApi: api, AccountApiError: class extends Error {} }));

import { account } from './account.svelte.ts';
import { adultCheck, ensureAdult } from './adult-check.svelte.ts';

const user = (adult: boolean) => ({ id: 'u1', adult, adultAt: null }) as unknown as AccountUser;

// In this order: the first test needs the account as a page finds it, still being checked.
describe('asking whether someone is 18 or over', () => {
	// A page opened by a room's link asks before the session check is back: it waits for it,
	// so the yes is kept on the account, which the room checks.
	it('waits for the account, then keeps the yes on it', async () => {
		expect(account.status).toBe('checking');
		let known!: (info: unknown) => void;
		api.session.mockReturnValue(new Promise((resolve) => (known = resolve)));
		api.setAdult.mockResolvedValue(user(true));

		const adult = ensureAdult('public-games');
		await Promise.resolve();
		expect(adultCheck.asking).toBeUndefined();

		known({ user: user(false), delivery: 'unavailable' });
		await vi.waitFor(() => expect(adultCheck.asking).toBe('public-games'));
		adultCheck.answer(true);
		expect(await adult).toBe(true);
		expect(api.setAdult).toHaveBeenCalledWith(true);
		expect(account.user?.adult).toBe(true);
	});

	// Join game asks from an effect when a listed room turns them away for age; the question
	// once read and wrote its own state there, and the effect ran until Svelte stopped it
	// (effect_update_depth_exceeded, 2026-12-23).
	it('asks once from an effect, without running it again', () => {
		account.forget();
		let runs = 0;
		const cleanup = $effect.root(() => {
			$effect(() => {
				runs++;
				void ensureAdult('public-games');
			});
		});
		expect(() => flushSync()).not.toThrow();
		expect(runs).toBe(1);
		expect(adultCheck.asking).toBe('public-games');
		adultCheck.answer(false);
		cleanup();
	});
});
