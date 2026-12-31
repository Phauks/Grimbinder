import { beforeEach, describe, expect, it } from 'vitest';
import type { ForumPost } from '#lib/core/forum/forum.ts';
import { keepSeen, newReplies } from './forum-seen.ts';

const post = (n: number, replies: number, kept = false) =>
	({
		n,
		replies,
		...(kept && { request: { ask: 'fix', status: 'new', private: true } })
	}) as ForumPost;

beforeEach(() => localStorage.clear());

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
});
