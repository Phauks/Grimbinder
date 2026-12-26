import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { accountApi } from './account-api.ts';
import { account } from './account.svelte.ts';
import { adultCheck, ensureAdult } from './adult-check.svelte.ts';
import type { AccountUser } from '#lib/core/protocol/account/account-protocol.ts';

// Signed in, so the answer is the account's: one kept on the device would reach other test files.
const reader: AccountUser = {
	id: 'a',
	email: 'a@example.com',
	username: 'reader',
	icon: null,
	hasPassword: false,
	adult: false,
	adultAt: null,
	createdAt: 0
};

describe('ensureAdult', () => {
	beforeEach(() => {
		vi.spyOn(accountApi, 'session').mockResolvedValue({ user: reader, delivery: 'email' });
		vi.spyOn(accountApi, 'setAdult').mockResolvedValue({ ...reader, adult: true, adultAt: 1 });
	});
	afterEach(() => {
		adultCheck.answer(false);
		vi.restoreAllMocks();
	});

	// A room that turns a phone away for its age asks from an effect. That effect read the
	// question it had just put up, so it ran until Svelte stopped it (2026-12-23). Nor does it run
	// again as the page learns who is signed in, or as they answer.
	it('asks once from an effect, on a page still checking who is signed in', async () => {
		expect(account.status).toBe('checking');
		let runs = 0;
		const answers: boolean[] = [];
		const stop = $effect.root(() => {
			$effect(() => {
				runs++;
				void ensureAdult('public-games').then((adult) => answers.push(adult));
			});
		});
		flushSync();
		await expect.poll(() => adultCheck.asking).toBe('public-games');
		expect(runs).toBe(1);

		adultCheck.answer(true);
		flushSync();
		await expect.poll(() => answers).toEqual([true]);
		expect(runs).toBe(1);
		expect(adultCheck.asking).toBeUndefined();
		expect(account.user?.adult).toBe(true);
		stop();
	});
});
