import { describe, expect, it } from 'vitest';
import {
	FORUM_CHAT,
	forumLine,
	inReadingOrder,
	MAX_POST_TEXT,
	parsePostPath,
	postPath,
	readListRequest,
	readPost,
	reportedPost
} from './forum.ts';

describe('a post as sent', () => {
	const post = { board: 'rulings', title: ' A  tie\nvote ', text: 'Who dies?', game: 'werewolf' };

	it('is trimmed, with its title on one line', () => {
		expect(readPost(post)).toEqual({ ...post, title: 'A tie vote' });
	});

	it('needs a known board, a title and words that fit', () => {
		expect(readPost({ ...post, board: 'pets' })).toBeUndefined();
		expect(readPost({ ...post, title: '  ' })).toBeUndefined();
		expect(readPost({ ...post, text: 'a'.repeat(MAX_POST_TEXT + 1) })).toBeUndefined();
		expect(readPost(null)).toBeUndefined();
	});

	it('is about any game when the game is none it can read', () => {
		expect(readPost({ ...post, game: '<b>' })).not.toHaveProperty('game');
	});
});

it('reads a search, leaving out what it cannot read', () => {
	expect(readListRequest({ board: 'x', search: ' tie ', page: 3 })).toEqual({
		search: 'tie',
		page: 3
	});
	expect(readListRequest(undefined)).toEqual({ page: 1 });
	expect(readListRequest({ page: -2 }).page).toBe(1);
});

it('reads back the paths it writes, and no others', () => {
	expect(parsePostPath(postPath(58))).toEqual({ n: 58 });
	expect(parsePostPath(postPath(58, 'settle'))).toEqual({ n: 58, action: 'settle' });
	expect(parsePostPath('/api/forum/posts/58/destroy')).toBeUndefined();
	expect(parsePostPath('/api/forum/posts/0')).toBeUndefined();
});

it('names a post or a reply in a report, and reads nothing else for one', () => {
	const reply = crypto.randomUUID();
	for (const place of [{ n: 58 }, { n: 58, reply }]) {
		expect(reportedPost(FORUM_CHAT, forumLine(place))).toEqual(place);
	}
	expect(reportedPost(FORUM_CHAT, '58/nonsense')).toBeUndefined();
	expect(reportedPost('g-ABCD2345', '58')).toBeUndefined();
});

it('puts each reply before those under it', () => {
	const replies = [{ id: 'a' }, { id: 'b' }, { id: 'c', under: 'a' }, { id: 'd', under: 'b' }];
	expect(inReadingOrder(replies).map((r) => r.id)).toEqual(['a', 'c', 'b', 'd']);
});
