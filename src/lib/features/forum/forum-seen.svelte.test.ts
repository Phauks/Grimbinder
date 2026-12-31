import { beforeEach, describe, expect, it } from 'vitest';
import type { ForumPost } from '#lib/core/forum/forum.ts';
import type { AccountUser } from '#lib/core/protocol/account/account-protocol.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { keepSeen, newReplies } from './forum-seen.ts';

const post = (n: number, replies: number, kept = false) =>
	({
		n,
		replies,
		...(kept && { request: { ask: 'fix', status: 'new', private: true } })
	}) as ForumPost;

const use = (id: string) =>
	account.changed({
		user: { id, email: `${id}@example.com` } as AccountUser,
		delivery: 'preview'
	});

beforeEach(() => {
	localStorage.clear();
	use('ann');
});

describe('new replies', () => {
	it('are those since the post was last open here', () => {
		keepSeen({ n: 1, replies: 4 });
		expect(newReplies()(post(1, 6))).toBe(2);
		keepSeen({ n: 1, replies: 6 });
		expect(newReplies()(post(1, 6))).toBe(0);
	});

	it('are none in a post never opened, or once some were deleted', () => {
		expect(newReplies()(post(2, 9))).toBe(0);
		keepSeen({ n: 2, replies: 9 });
		expect(newReplies()(post(2, 7))).toBe(0);
	});

	it('keep a private request apart from the post of its number', () => {
		keepSeen({ n: 3, replies: 0, private: true });
		expect(newReplies()(post(3, 5))).toBe(0);
		expect(newReplies()(post(3, 1, true))).toBe(1);
	});

	it('are not for another account on the same device', () => {
		keepSeen({ n: 4, replies: 1 });
		use('ben');
		expect(newReplies()(post(4, 3))).toBe(0);
		keepSeen({ n: 5, replies: 1 });
		expect(Object.values(localStorage).join()).not.toContain('"4"');
	});
});
