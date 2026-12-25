import { describe, expect, it } from 'vitest';
import { AccountApiError } from '#lib/features/account/account-api.ts';
import type { DeviceAccounts, SessionInfo } from '#lib/core/protocol/account/account-protocol.ts';
import type { ForumList, ForumThread } from '#lib/core/forum/forum.ts';
import type { FriendsResponse } from '#lib/core/protocol/friends/friends-protocol.ts';
import type {
	MessagesResponse,
	OpenedChat,
	SentLine,
	StartedChat
} from '#lib/core/protocol/messages/messages-protocol.ts';
import { answerSample, PASS } from './answers.ts';

const get = <T>(path: string) => answerSample(path) as T;
const post = <T>(path: string, body: object) => answerSample(path, 'POST', body) as T;
const names = (list: readonly { username: string | null }[]) => list.map((one) => one.username);

describe("the Features page's sample account", () => {
	it('is signed in, with nothing of a real account', () => {
		const { user, admin } = get<SessionInfo>('/api/auth/session');
		expect(user).toMatchObject({ username: 'You', email: 'you@example.com' });
		expect(admin).toBeUndefined();
		// Another waits beside it, to show switching.
		const { accounts } = get<DeviceAccounts>('/api/auth/accounts');
		expect(accounts.map((one) => one.inUse)).toEqual([true, false]);
	});

	it('takes a friend request, asks a recent player and blocks a friend', () => {
		const [eve] = get<FriendsResponse>('/api/friends').incoming;
		const added = post<FriendsResponse>('/api/friends/accept', { id: eve.id });
		expect(added.incoming).toEqual([]);
		expect(names(added.friends)).toContain('Eve');

		const [dev] = added.recent ?? [];
		expect(post('/api/friends/recent', { recent: dev.id })).toEqual({ state: 'add' });
		expect(post('/api/friends/recent', { recent: dev.id, send: true })).toEqual({
			state: 'requested'
		});

		const ben = added.friends.find((one) => one.username === 'Ben');
		const after = post<FriendsResponse>('/api/friends/block', { id: ben?.id });
		expect(names(after.friends)).not.toContain('Ben');
		expect(names(after.blocked)).toEqual(['Ben']);
		expect(names(after.outgoing)).toContain('Dev');
	});

	it('writes, reacts and pins in a chat, and starts one', () => {
		const [first] = get<MessagesResponse>('/api/messages').chats;
		const { line } = post<SentLine>('/api/messages/send', { chat: first.id, text: 'See you' });
		post('/api/messages/react', { chat: first.id, line: line.id, emoji: '👍', on: true });
		post('/api/messages/pin', { chat: first.id, line: line.id, on: true });
		const opened = post<OpenedChat>('/api/messages/open', { chat: first.id });
		expect(opened.lines.at(-1)).toMatchObject({
			text: 'See you',
			reactions: { '👍': [line.from] }
		});
		expect(opened.pins.map((one) => one.id)).toContain(line.id);

		const started = post<StartedChat>('/api/messages/start', { ids: ['sample-cat'] });
		expect(started.chats[0]).toMatchObject({ id: started.chat, people: [{ username: 'Cat' }] });
		// The one there is with a friend, not a second.
		expect(post<StartedChat>('/api/messages/start', { ids: ['sample-ana'] }).chat).toBe(first.id);
	});

	it('reads, searches and answers the forum, and refuses a report or a block', () => {
		const list = (asked: object) => post<ForumList>('/api/forum/list', asked).posts;
		expect(list({ page: 1 })[0]).toMatchObject({ board: 'news', pinned: true });
		const [found] = list({ page: 1, search: 'take back a vote' });
		expect(found).toMatchObject({ board: 'rulings', settled: true });

		const path = `/api/forum/posts/${found.n}`;
		const [first] = get<ForumThread>(path).replies;
		const after = post<ForumThread>(`${path}/reply`, { text: 'Thanks', under: first.id });
		expect(after.replies.map((one) => one.text)).toContain('Thanks');
		expect(after.post.replies).toBe(3);
		expect(post<ForumThread>(`${path}/settle`, { reply: null }).post.settled).toBe(false);

		const started = post<ForumThread>('/api/forum/posts', {
			board: 'general',
			title: 'Hello',
			text: 'New here'
		});
		expect(list({ page: 1, board: 'general' })).toEqual([started.post]);
		expect(() => post(`${path}/block`, {})).toThrow(AccountApiError);
	});

	it('refuses whatever would change something real, and reads only public lists', () => {
		for (const [method, path] of [
			['POST', '/api/auth/signout'],
			['DELETE', '/api/account'],
			['POST', '/api/account/sync'],
			['POST', '/api/workshop/publish'],
			['POST', '/api/payments/checkout'],
			['GET', '/api/account/export']
		])
			expect(() => answerSample(path, method, {})).toThrow(AccountApiError);
		expect(answerSample('/api/workshop')).toBe(PASS);
	});
});
