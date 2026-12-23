import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { accountApi } from './account-api.ts';
import { account } from './account.svelte.ts';
import { adultCheck, ensureAdult } from './adult-check.svelte.ts';
import { deviceAge } from './device-age.svelte.ts';

describe('ensureAdult', () => {
	beforeEach(async () => {
		vi.spyOn(accountApi, 'session').mockResolvedValue({ user: null, delivery: 'email' });
		await account.refresh();
	});
	afterEach(() => {
		adultCheck.answer(false);
		vi.restoreAllMocks();
	});

	// A room that turns a phone away for its age asks from an effect. That effect read the
	// question it had just put up, so it ran until Svelte stopped it (2026-12-23).
	it('asks once from an effect, which its answer does not run again', async () => {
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
		expect(deviceAge.atLeast(18)).toBe(true);
		stop();
	});
});
