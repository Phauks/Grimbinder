import { flushSync } from 'svelte';
import { beforeEach, expect, it, vi } from 'vitest';
import type { AccountUser } from '#lib/core/protocol/account/account-protocol.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import * as api from '#lib/features/account/account-api.ts';
import { HelperTalk } from './helper-talk.svelte.ts';

vi.mock('#lib/features/account/account-api.ts', { spy: true });

const status = { allowed: true, left: 74 };
const failed = () => new api.AccountApiError('Try again in a minute.', 502);
const answers = vi.mocked(api.call);

beforeEach(() => {
	answers.mockReset();
	vi.spyOn(account, 'user', 'get').mockReturnValue({ id: 'ann' } as AccountUser);
});

// Saying you're 18 or over updates the account, so the Helper loads again beside the first ask.
it('keeps what went wrong with an ask, whenever a load beside it starts or ends', async () => {
	answers.mockResolvedValueOnce(status);
	const talk = new HelperTalk('character');
	await talk.load();

	let loaded: (answer: unknown) => void = () => {};
	answers.mockReturnValueOnce(new Promise((done) => (loaded = done)));
	const loading = talk.load();
	answers.mockRejectedValueOnce(failed());
	talk.text = 'A villager';
	await talk.ask(undefined);
	loaded(status);
	await loading;
	expect(talk.problem).toBe('Try again in a minute.');
	expect(talk.text).toBe('A villager');

	answers.mockResolvedValueOnce(status);
	await talk.load();
	expect(talk.problem).toBe('Try again in a minute.');

	// The next ask clears it.
	answers.mockResolvedValueOnce({ ...status, answer: { reply: 'Here you are.', byHand: [] } });
	await talk.ask(undefined);
	expect(talk.problem).toBe('');
});

it('clears why a load failed once one works', async () => {
	const talk = new HelperTalk('character');
	answers.mockRejectedValueOnce(failed());
	await talk.load();
	expect(talk.problem).toBe('Try again in a minute.');
	answers.mockResolvedValueOnce(status);
	await talk.load();
	expect(talk.problem).toBe('');
});

it('doesn’t load again because an ask failed', async () => {
	answers.mockResolvedValue(status);
	const talk = new HelperTalk('character');
	// As the panel loads it.
	const stop = $effect.root(() => {
		$effect(() => void talk.load());
	});
	flushSync();
	await vi.waitFor(() => expect(talk.status).toEqual(status));
	answers.mockRejectedValueOnce(failed());
	talk.text = 'A villager';
	await talk.ask(undefined);
	flushSync();
	expect(answers).toHaveBeenCalledTimes(2);
	expect(talk.problem).toBe('Try again in a minute.');
	stop();
});
