import { beforeEach, describe, expect, it } from 'vitest';
import { account } from '#lib/features/account/account.svelte.ts';
import type { AccountUser, SessionInfo } from '#lib/core/protocol/account/account-protocol.ts';
import { keepWords, keptWords } from './feedback-words.ts';

/** Feedback being written, on a device several people use (the privacy review, 2026-12-25). */
const typed = { ask: 'fix', title: 'The bell', text: 'It rang.', contact: 'me' } as const;
const use = (id?: string) =>
	account.changed({
		user: id ? ({ id, email: `${id}@example.com` } as AccountUser) : null,
		delivery: 'preview'
	} satisfies SessionInfo);
const stored = () => Object.values(localStorage).join();

beforeEach(() => {
	localStorage.clear();
	use();
});

describe('unsent feedback', () => {
	it('is still there for whoever typed it, until it is sent', () => {
		use('ann');
		keepWords(typed);
		expect(keptWords()).toEqual(typed);
		keepWords(undefined);
		expect(keptWords()).toBeUndefined();
	});

	it('goes as its writer signs out', () => {
		use('ann');
		keepWords(typed);
		use();
		expect(stored()).not.toContain('It rang.');
		expect(keptWords()).toBeUndefined();
	});

	it('goes as another account takes over', () => {
		use('ann');
		keepWords(typed);
		use('ben');
		expect(stored()).not.toContain('It rang.');
	});

	it('typed signed out, goes along to the account signed in to, and then with it', () => {
		keepWords(typed);
		use('ann');
		expect(keptWords()).toEqual(typed);
		use();
		expect(keptWords()).toBeUndefined();
	});
});
