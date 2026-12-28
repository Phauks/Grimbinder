import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	chatAndChannel,
	groupChatId,
	groupOfChat,
	HISTORY_FROM,
	CHATS_FROM_CHAT_PER_DAY,
	MESSAGES_API,
	MESSAGES_LIVE_API,
	messageActionApi,
	MAX_HEADINGS,
	MAX_PINS,
	type LiveEvent,
	type MessageAction,
	type MessagesResponse,
	type OpenedChat,
	type SentLine,
	type StartedChat,
	MAX_VOICE_CHANNELS,
	THREAD_LISTED_MS,
	threadId
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { REPORT_RULES } from '../../src/lib/core/protocol/reports/report-rules.ts';
import {
	CHANNEL_NAME_LINE,
	headingLine
} from '../../src/lib/core/protocol/reports/reports-protocol.ts';
import type { AccountChatRoom } from './chat.ts';
import type { MessagesEnv } from './places.ts';
import { pushDevices, type NewLine } from './push.ts';
import { Device, openRoom, SITE, signedIn, testEnv } from '../testing/client.ts';

/** Messages between accounts (Trevor, 2026-12-22), through the real routes and objects. */
type Person = Device & { id: string; name: string };

let people = 0;
async function newPerson(): Promise<Person> {
	const name = `person${++people}`;
	return Object.assign(await signedIn(`${name}@example.com`, name), { name });
}

async function befriend(a: Person, b: Person): Promise<void> {
	expect((await a.post('/api/friends/requests', { username: b.name })).status).toBe(200);
	expect((await b.post('/api/friends/accept', { id: a.id })).status).toBe(200);
}

const act = (who: Device, action: MessageAction, body: object) =>
	who.post(messageActionApi(action), body);

async function done<T>(who: Device, action: MessageAction, body: object): Promise<T> {
	const answer = await act(who, action, body);
	expect(answer.status, action).toBe(200);
	return (await answer.json()) as T;
}

const list = async (who: Device) =>
	((await (await who.get(MESSAGES_API)).json()) as MessagesResponse).chats;
const open = (who: Device, chat: string) => done<OpenedChat>(who, 'open', { chat });
const texts = async (who: Device, chat: string) =>
	(await open(who, chat)).lines.filter((line) => !line.event).map((line) => line.text);
const say = async (who: Device, chat: string, text: string) =>
	(await done<SentLine>(who, 'send', { chat, text })).line;
const startChat = async (who: Device, others: Person[], name?: string) =>
	(await done<StartedChat>(who, 'start', { ids: others.map((o) => o.id), name })).chat;

async function friends(count: number): Promise<Person[]> {
	const all = await Promise.all(Array.from({ length: count }, newPerson));
	for (const other of all.slice(1)) await befriend(all[0], other);
	return all;
}

async function newGroup(owner: Person, members: Person[]): Promise<string> {
	const made = await owner.post('/api/friends/groups/create', { name: 'Cafe' });
	const { code } = (await made.json()) as { code: string };
	for (const member of members) {
		await member.post('/api/friends/groups/join', { code });
		await owner.post('/api/friends/groups/approve', { code, id: member.id });
		// The member's own list takes the group in when it next loads.
		await member.get('/api/friends/groups');
	}
	return code;
}

/** A group whose members all said yes to its chat. */
async function groupChat(owner: Person, members: Person[]): Promise<string> {
	const chat = groupChatId(await newGroup(owner, members));
	for (const one of [owner, ...members]) await done(one, 'answer', { chat, join: true });
	return chat;
}

describe('a chat with one friend', () => {
	it('reaches the friend, counts as unread until it is opened, and is one chat for both', async () => {
		const [ann, ben] = await friends(2);
		const chat = await startChat(ann, [ben]);
		expect(await list(ben)).toEqual([]);
		await say(ann, chat, 'Good game!');
		const [mine] = await list(ben);
		expect(mine).toMatchObject({ id: chat, kind: 'pair', unread: 1, last: { text: 'Good game!' } });
		expect(mine.people).toEqual([{ id: ann.id, username: ann.name, icon: null }]);
		expect(await texts(ben, chat)).toEqual(['Good game!']);
		expect((await list(ben))[0].unread).toBe(0);
		expect(await startChat(ben, [ann])).toBe(chat);
	});

	it('is only between friends', async () => {
		const [ann, ben, cat] = await Promise.all([newPerson(), newPerson(), newPerson()]);
		expect((await act(ann, 'start', { ids: [ben.id] })).status).toBe(404);
		await befriend(ann, ben);
		const chat = await startChat(ann, [ben]);
		await say(ann, chat, 'Hello');
		for (const [action, body] of [
			['open', {}],
			['send', { text: 'Hi' }],
			['edit', { line: '1', text: 'Hi' }],
			['delete', { line: '1' }],
			['react', { line: '1', emoji: '👍', on: true }],
			['pin', { line: '1', on: true }],
			['read', { at: 1 }],
			['add', { ids: [ann.id] }],
			['leave', {}],
			['answer', { join: true }],
			['switch', { off: true }]
		] as const) {
			expect((await act(cat, action, { chat, ...body })).status, action).toBe(404);
		}
	});

	it('closes when the two stop being friends, and keeps what was said', async () => {
		const [ann, ben] = await friends(2);
		const chat = await startChat(ann, [ben]);
		await say(ann, chat, 'Hello');
		await ben.post('/api/friends/remove', { id: ann.id });
		expect((await act(ann, 'send', { chat, text: 'Still there?' })).status).toBe(409);
		expect((await list(ann))[0].closed).toBe('not-friends');
		expect(await texts(ben, chat)).toEqual(['Hello']);
	});

	it('leaves the list of whoever blocks, and the other sees no more than not being friends', async () => {
		const [ann, ben] = await friends(2);
		const chat = await startChat(ann, [ben]);
		await say(ann, chat, 'Hello');
		await ben.post('/api/friends/block', { id: ann.id });
		expect(await list(ben)).toEqual([]);
		expect((await list(ann))[0]).toMatchObject({ closed: 'not-friends' });
		expect((await act(ann, 'send', { chat, text: 'Hi' })).status).toBe(409);
		expect((await act(ben, 'send', { chat, text: 'Hi' })).status).toBe(409);
	});

	it('pauses while both are in one room, unless one hides being on', async () => {
		const [ann, ben] = await friends(2);
		const chat = await startChat(ann, [ben]);
		const now = Date.now();
		const book = (id: string) => testEnv.FRIEND_BOOKS.get(testEnv.FRIEND_BOOKS.idFromName(id));
		await book(ann.id).joinedRoom('ABCD', now);
		await say(ann, chat, 'Coming?');
		await book(ben.id).joinedRoom('ABCD', now);
		expect((await list(ann))[0].closed).toBe('same-room');
		expect((await act(ann, 'send', { chat, text: 'Psst' })).status).toBe(409);
		await book(ben.id).setShowsPresence(false);
		await say(ann, chat, 'Fine');
	});
});

describe('a line', () => {
	it('can be edited, reacted to and deleted, each only by those who may', async () => {
		const [ann, ben] = await friends(2);
		const chat = await startChat(ann, [ben]);
		const { id: line } = await say(ann, chat, 'Frday?');
		expect((await act(ben, 'edit', { chat, line, text: 'Mine' })).status).toBe(404);
		const edited = await done<SentLine>(ann, 'edit', { chat, line, text: 'Friday?' });
		expect(edited.line).toMatchObject({ text: 'Friday?', history: [{ text: 'Frday?' }] });
		const liked = await done<SentLine>(ben, 'react', { chat, line, emoji: '👍', on: true });
		expect(liked.line.reactions).toEqual({ '👍': [ben.id] });
		expect((await act(ben, 'react', { chat, line, emoji: 'x', on: true })).status).toBe(404);
		expect((await act(ben, 'delete', { chat, line })).status).toBe(404);
		await done(ann, 'delete', { chat, line });
		expect(await texts(ben, chat)).toEqual([]);
	});

	it('pins lines for both, until one is unpinned, deleted or a year old', async () => {
		const [ann, ben] = await friends(2);
		const chat = await startChat(ann, [ben]);
		const pins = async (who: Device) => (await open(who, chat)).pins.map((line) => line.text);
		const first = await say(ann, chat, 'House rules');
		const second = await say(ben, chat, 'Friday at 7');
		const pin = (who: Device, line: string, on: boolean) => act(who, 'pin', { chat, line, on });
		for (const { id } of [second, first]) expect((await pin(ben, id, true)).status).toBe(200);
		expect(await pins(ann)).toEqual(['House rules', 'Friday at 7']);
		expect((await open(ann, chat)).lines.map((line) => line.pinned)).toEqual([true, true]);
		// Either may unpin what the other pinned, and pinning twice is pinning once.
		await pin(ben, first.id, true);
		await pin(ann, first.id, false);
		expect(await pins(ben)).toEqual(['Friday at 7']);
		await done(ben, 'delete', { chat, line: second.id });
		expect(await pins(ann)).toEqual([]);
		expect((await pin(ann, second.id, true)).status).toBe(404);
	});

	it('takes only so many pins at once', async () => {
		const [ann, ben] = await friends(2);
		const chat = await startChat(ann, [ben]);
		const { id } = await say(ann, chat, 'One more');
		const room = testEnv.ACCOUNT_CHATS.get(testEnv.ACCOUNT_CHATS.idFromName(chat));
		await runInDurableObject(room, (_, { storage }) => {
			for (let i = 0; i < MAX_PINS; i++) {
				const { id } = storage.sql
					.exec<{ id: number }>(
						"INSERT INTO line (sender, text, at) VALUES ('x', 'Pinned', ?) RETURNING id",
						Date.now()
					)
					.one();
				storage.sql.exec('INSERT INTO pin (line) VALUES (?)', id);
			}
		});
		expect((await act(ann, 'pin', { chat, line: id, on: true })).status).toBe(409);
	});

	it('is refused when empty or when too many come at once', async () => {
		const [ann, ben] = await friends(2);
		const chat = await startChat(ann, [ben]);
		expect((await act(ann, 'send', { chat, text: '  ' })).status).toBe(404);
		for (let i = 0; i < 8; i++) await say(ann, chat, `${i}`);
		expect((await act(ann, 'send', { chat, text: '9' })).status).toBe(429);
	});

	it('is deleted a year after it was sent', async () => {
		const [ann, ben] = await friends(2);
		const chat = await startChat(ann, [ben]);
		await say(ann, chat, 'Old');
		await say(ann, chat, 'New');
		const stub = testEnv.ACCOUNT_CHATS.get(testEnv.ACCOUNT_CHATS.idFromName(chat));
		await runInDurableObject(stub, (_room: AccountChatRoom, state) => {
			state.storage.sql.exec("UPDATE line SET at = at - ? WHERE text = 'Old'", 366 * 86_400_000);
		});
		expect(await runDurableObjectAlarm(stub)).toBe(true);
		expect(await texts(ben, chat)).toEqual(['New']);
	});
});

describe('a chat with several people', () => {
	it('asks each friend, who reads and writes only after saying yes', async () => {
		const [ann, ben, cat] = await friends(3);
		const chat = await startChat(ann, [ben, cat], 'Friday crew');
		await say(ann, chat, 'Who is in?');
		const [asked] = await list(ben);
		expect(asked).toMatchObject({ name: 'Friday crew', askedBy: { id: ann.id }, unread: 0 });
		expect(asked.last).toBeUndefined();
		expect((await act(ben, 'open', { chat })).status).toBe(404);
		expect((await act(ben, 'send', { chat, text: 'Me' })).status).toBe(404);
		await done(ben, 'answer', { chat, join: true });
		expect(await texts(ben, chat)).toEqual(['Who is in?']);
		await done(cat, 'answer', { chat, join: false });
		expect(await list(cat)).toEqual([]);
		expect((await list(ann))[0]).toMatchObject({ members: 2 });
	});

	it('keeps both when one blocks the other, who is left out of what they see', async () => {
		const [ann, ben, cat] = await friends(3);
		await befriend(ben, cat);
		const chat = await startChat(ann, [ben, cat]);
		await done(ben, 'answer', { chat, join: true });
		await done(cat, 'answer', { chat, join: true });
		const { id: line } = await say(ann, chat, 'Hello both');
		await done(cat, 'react', { chat, line, emoji: '👍', on: true });
		await ben.post('/api/friends/block', { id: cat.id });
		await say(cat, chat, 'Hello Ben');
		const seen = (await open(ben, chat)).lines.filter((l) => !l.event);
		expect(seen.map((l) => l.text)).toEqual(['Hello both']);
		expect(seen[0].reactions).toEqual({});
		expect((await list(ben))[0].last?.text).toBe('Hello both');
		expect(await texts(cat, chat)).toEqual(['Hello both', 'Hello Ben']);
	});

	it('goes when the last person in it leaves', async () => {
		const [ann, ben, cat] = await friends(3);
		const chat = await startChat(ann, [ben, cat]);
		await done(ann, 'leave', { chat });
		expect(await list(ben)).toEqual([]);
		expect(await list(cat)).toEqual([]);
	});
});

describe('people added to a chat', () => {
	/** What each event in the chat says, by username, newest last. */
	async function happened(who: Person, chat: string): Promise<string[]> {
		const { lines, people } = await open(who, chat);
		const name = (id: string) => people.find((person) => person.id === id)?.username;
		return lines.flatMap(({ from, text, event }) =>
			event
				? [
						[
							name(from),
							event.kind,
							...(event.who ?? []).map(name),
							event.history && 'history',
							text
						]
							.filter(Boolean)
							.join(' ')
					]
				: []
		);
	}
	const asked = async (who: Person, chat: string) =>
		(await list(who)).find((each) => each.id === chat);
	const room = (chat: string) => testEnv.ACCOUNT_CHATS.get(testEnv.ACCOUNT_CHATS.idFromName(chat));

	/** Ann, Ben and Cat, all in one chat made at `at`, and Dan and Eve, friends of Ann's. */
	async function chatOfThree(at = now) {
		const [ann, ben, cat, dan, eve] = await friends(5);
		vi.setSystemTime((now = at));
		const chat = await startChat(ann, [ben, cat], 'Friday');
		for (const one of [ben, cat]) await done(one, 'answer', { chat, join: true });
		return { ann, ben, cat, dan, eve, chat };
	}
	let now = 0;
	/** Lines sent at one moment can't be told apart by when they were sent. */
	const later = (ms = 60_000) => vi.setSystemTime((now += ms));

	beforeEach(() => {
		// Never behind the real clock, which alarms go by: one that signing in sets an hour on
		// would be overdue at once, and go off again and again.
		now = Math.max(HISTORY_FROM, Date.now());
		vi.useFakeTimers({ toFake: ['Date'] });
		later();
	});
	afterEach(() => void vi.useRealTimers());

	it('see its earlier messages, after everyone is told and they say yes', async () => {
		const { ann, ben, dan, chat } = await chatOfThree();
		later();
		const { id: line } = await say(ann, chat, 'Seven o’clok');
		await done(ann, 'edit', { chat, line, text: 'Seven o’clock' });
		later();
		await done(ann, 'add', { chat, ids: [dan.id] });
		expect((await happened(ben, chat)).at(-1)).toBe(`${ann.name} asked ${dan.name} history`);
		expect(await asked(dan, chat)).toMatchObject({ notJoined: true, history: true });
		expect((await act(dan, 'open', { chat })).status).toBe(404);
		later();
		await done(dan, 'answer', { chat, join: true });
		expect(await texts(dan, chat)).toEqual(['Seven o’clock']);
		expect((await happened(ben, chat)).at(-1)).toBe(`${dan.name} joined`);
		// Not what it said before the edit, here or in answer to a reaction.
		const seen = (await open(dan, chat)).lines.find((each) => each.id === line);
		expect(seen?.history).toBeUndefined();
		const liked = await done<SentLine>(dan, 'react', { chat, line, emoji: '👍', on: true });
		expect(liked.line.history).toBeUndefined();
		expect((await open(ben, chat)).lines.find((each) => each.id === line)?.history).toHaveLength(1);
	});

	it('never see messages from before the app said that they could', async () => {
		const { ann, dan, eve, chat } = await chatOfThree(HISTORY_FROM - 60 * 60_000);
		await say(ann, chat, 'Old');
		await done(ann, 'add', { chat, ids: [dan.id] });
		expect((await happened(ann, chat)).at(-1)).toBe(`${ann.name} asked ${dan.name}`);
		expect((await asked(dan, chat))?.history).toBeUndefined();
		later(2 * 60 * 60_000);
		await say(ann, chat, 'New');
		later();
		await done(ann, 'add', { chat, ids: [eve.id] });
		await done(eve, 'answer', { chat, join: true });
		expect(await texts(eve, chat)).toEqual(['New']);
	});

	it('see no further back than who adds them', async () => {
		const { ann, ben, dan, eve, chat } = await chatOfThree();
		await befriend(dan, eve);
		await say(ann, chat, 'Before Dan');
		// Dan came in without history, as people did before.
		await runInDurableObject(room(chat), (_: AccountChatRoom, state) =>
			state.storage.sql.exec(
				"INSERT INTO member (id, state, asked_by, since) VALUES (?, 'in', ?, ?)",
				dan.id,
				ben.id,
				now + 1000
			)
		);
		await testEnv.FRIEND_BOOKS.get(testEnv.FRIEND_BOOKS.idFromName(dan.id)).noteChat(
			chat,
			true,
			now
		);
		later();
		await say(ann, chat, 'With Dan');
		later();
		await done(dan, 'add', { chat, ids: [eve.id] });
		await done(eve, 'answer', { chat, join: true });
		expect(await texts(eve, chat)).toEqual(['With Dan']);
	});

	it('don’t see what someone who blocks them wrote before, and nothing says so', async () => {
		const { ann, ben, dan, chat } = await chatOfThree();
		later();
		const { id: bens } = await say(ben, chat, 'From Ben');
		const { id: anns } = await say(ann, chat, 'From Ann');
		await done(ben, 'react', { chat, line: anns, emoji: '👍', on: true });
		await done(ann, 'pin', { chat, line: bens, on: true });
		later();
		await done(ann, 'add', { chat, ids: [dan.id] });
		// Blocked after Dan was asked, and before Dan says yes.
		expect((await ben.post('/api/friends/block', { username: dan.name })).status).toBe(200);
		later();
		await done(dan, 'answer', { chat, join: true });
		const seen = await open(dan, chat);
		expect(seen.lines.filter((line) => !line.event).map((line) => line.text)).toEqual(['From Ann']);
		expect(seen.lines.find((line) => line.id === anns)?.reactions).toEqual({});
		expect(seen.pins).toEqual([]);
		expect((await act(dan, 'react', { chat, line: bens, emoji: '👍', on: true })).status).toBe(404);
		expect(JSON.stringify(await list(dan))).not.toContain('leftOut');
		// What Ben writes now reaches everyone in the chat, as before.
		later();
		await say(ben, chat, 'Hello all');
		expect(await texts(dan, chat)).toEqual(['From Ann', 'Hello all']);
	});

	it('don’t see that someone who blocks them reacted before, also when that is all they did', async () => {
		const { ann, ben, dan, chat } = await chatOfThree();
		later();
		const { id: line } = await say(ann, chat, 'From Ann');
		await done(ben, 'react', { chat, line, emoji: '👍', on: true });
		expect((await ben.post('/api/friends/block', { username: dan.name })).status).toBe(200);
		later();
		await done(ann, 'add', { chat, ids: [dan.id] });
		await done(dan, 'answer', { chat, join: true });
		const seen = (await open(dan, chat)).lines.find((each) => each.id === line);
		expect(seen).toMatchObject({ text: 'From Ann', reactions: {} });
	});

	it('can’t open an invite from before they were asked', async () => {
		const { ann, dan, chat } = await chatOfThree();
		later();
		const { line } = (await testEnv
			.DATA!.runMessages(ann.id, 'send', {
				chat,
				card: { kind: 'invite', title: 'Game night', target: '482913' }
			})
			.then((answer) => (answer.ok ? answer.body : undefined))) as SentLine;
		later();
		await done(ann, 'add', { chat, ids: [dan.id] });
		await done(dan, 'answer', { chat, join: true });
		const opened = await testEnv.DATA!.runMessages(dan.id, 'open-card', { chat, line: line.id });
		expect(opened).toMatchObject({ ok: true, body: { closed: true } });
	});

	it('are never added to a chat of two', async () => {
		const [ann, ben, cat] = await friends(3);
		const chat = await startChat(ann, [ben]);
		await say(ann, chat, 'Between us');
		expect((await act(ann, 'add', { chat, ids: [cat.id] })).status).toBe(404);
		expect((await act(ann, 'start', { ids: [cat.id], from: chat })).status).toBe(404);
		expect((await act(ann, 'name', { chat, name: 'Us' })).status).toBe(404);
	});

	it('leave a line when they come and go, and none when they say no', async () => {
		const { ann, ben, cat, dan, eve, chat } = await chatOfThree();
		later();
		await done(ann, 'add', { chat, ids: [dan.id, eve.id] });
		await done(dan, 'answer', { chat, join: false });
		await done(cat, 'leave', { chat });
		expect(await happened(ben, chat)).toEqual([
			`${ann.name} started ${ben.name} ${cat.name}`,
			`${ben.name} joined`,
			`${cat.name} joined`,
			`${ann.name} asked ${dan.name} ${eve.name} history`,
			`${cat.name} left`
		]);
		// They are lines, not messages.
		const [mine] = await list(ben);
		expect(mine.last).toBeUndefined();
		expect(mine.unread).toBe(0);
		const line = (await open(ben, chat)).lines.at(-1)!.id;
		for (const [action, body] of [
			['react', { emoji: '👍', on: true }],
			['pin', { on: true }],
			['delete', {}],
			['edit', { text: 'Hi' }]
		] as const) {
			expect((await act(cat, action, { chat, line, ...body })).status).toBe(404);
			expect((await act(ben, action, { chat, line, ...body })).status).toBe(404);
		}
	});

	it('still show as here to someone who blocks them', async () => {
		const { ben, cat, chat } = await chatOfThree();
		await ben.post('/api/friends/block', { id: cat.id });
		await done(cat, 'leave', { chat });
		expect((await happened(ben, chat)).at(-1)).toBe(`${cat.name} left`);
	});

	it('are told of once in a chat from before', async () => {
		const { ann, ben, chat } = await chatOfThree();
		await runInDurableObject(room(chat), (_: AccountChatRoom, state) =>
			state.storage.sql.exec('DELETE FROM told_of_history')
		);
		expect((await happened(ben, chat)).at(-1)).toBe('history');
		expect((await happened(ann, chat)).filter((line) => line === 'history')).toHaveLength(1);
	});

	it('can come into a new chat with the same people, who are asked again', async () => {
		const { ann, ben, cat, dan, chat } = await chatOfThree();
		await say(ann, chat, 'Not for Dan');
		await done(ben, 'answer', { chat, join: true });
		// Ben and Cat aren't friends; Ben can ask Cat in through this chat, and only with a friend.
		await befriend(ben, dan);
		expect((await act(ben, 'start', { ids: [cat.id], from: chat })).status).toBe(404);
		expect((await act(ben, 'start', { ids: [cat.id, dan.id] })).status).toBe(404);
		const { chat: next } = await done<StartedChat>(ben, 'start', { ids: [dan.id], from: chat });
		expect(await asked(cat, next)).toMatchObject({ askedBy: { id: ben.id }, sharedChat: chat });
		expect((await asked(cat, next))?.history).toBeUndefined();
		expect((await asked(dan, next))?.sharedChat).toBeUndefined();
		for (const one of [ann, cat, dan]) await done(one, 'answer', { chat: next, join: true });
		expect(await texts(dan, next)).toEqual([]);
		expect(await texts(cat, chat)).toEqual(['Not for Dan']);
	});

	it('can’t tell from a new chat who blocks its starter', async () => {
		const { ann, ben, cat, dan, chat } = await chatOfThree();
		await cat.post('/api/friends/block', { id: ann.id });
		const { chat: next } = await done<StartedChat>(ann, 'start', { ids: [dan.id], from: chat });
		// Cat, who blocks Ann, never sees it; to Ann that is no answer yet, as with Ben.
		expect(await asked(cat, next)).toBeUndefined();
		expect(await asked(ben, next)).toBeDefined();
		const { waiting } = (await asked(ann, next))!;
		expect([...waiting!].sort()).toEqual([ben.id, cat.id, dan.id].sort());
		// Those whom Ann blocks aren't asked at all.
		await ann.post('/api/friends/block', { id: ben.id });
		const again = await done<StartedChat>(ann, 'start', { ids: [dan.id], from: chat });
		expect((await asked(ann, again.chat))?.waiting).not.toContain(ben.id);
	});

	it('are asked into only so many new chats a day', async () => {
		const { ann, dan, chat } = await chatOfThree();
		const start = () => act(ann, 'start', { ids: [dan.id], from: chat });
		for (let i = 0; i < CHATS_FROM_CHAT_PER_DAY; i++) expect((await start()).status).toBe(200);
		expect((await start()).status).toBe(429);
		later(25 * 60 * 60_000);
		expect((await start()).status).toBe(200);
	});

	it('take the lines about them along when their account is deleted', async () => {
		const { ann, ben, cat, dan, chat } = await chatOfThree();
		await done(ann, 'add', { chat, ids: [dan.id] });
		await done(dan, 'answer', { chat, join: true });
		const file = await (await dan.get('/api/account/export')).text();
		expect(JSON.parse(file)).toMatchObject({
			messages: [
				{
					events: [
						{ what: 'asked', by: 'someone else' },
						{ what: 'joined', by: 'you' }
					]
				}
			]
		});
		await testEnv.DATA!.forgetMessages(dan.id);
		expect(await happened(ben, chat)).toEqual([
			`${ann.name} started ${ben.name} ${cat.name}`,
			`${ben.name} joined`,
			`${cat.name} joined`
		]);
	});

	it('name the chat, all of them, and the newest name is the one it says', async () => {
		const { ann, ben, dan, chat } = await chatOfThree();
		await done(ann, 'add', { chat, ids: [dan.id] });
		expect((await act(dan, 'name', { chat, name: 'Mine' })).status).toBe(404);
		await done(ben, 'name', { chat, name: '  Sunday  crew ' });
		expect((await asked(ann, chat))?.name).toBe('Sunday crew');
		expect((await happened(ann, chat)).at(-1)).toBe(`${ben.name} named Sunday crew`);
		// The same name again says nothing.
		await done(ann, 'name', { chat, name: 'Sunday crew' });
		expect((await happened(ann, chat)).at(-1)).toBe(`${ben.name} named Sunday crew`);
		later();
		await done(ann, 'name', { chat, name: '' });
		const said = await happened(ann, chat);
		expect(said.at(-1)).toBe(`${ann.name} named`);
		expect(said.join()).not.toContain('Sunday crew');
	});

	it('leave no earlier name in the chat, however soon it changes, and only so many at once', async () => {
		const { ann, ben, chat } = await chatOfThree();
		later();
		await done(ann, 'name', { chat, name: 'Rude words' });
		later(3000);
		await done(ben, 'name', { chat, name: 'Friday' });
		expect(JSON.stringify(await open(ben, chat))).not.toContain('Rude');
		for (let i = 0; i < 7; i++) await done(ben, 'name', { chat, name: `Name ${i}` });
		expect((await act(ben, 'name', { chat, name: 'One more' })).status).toBe(429);
		expect((await act(ben, 'send', { chat, text: 'Hi' })).status).toBe(429);
		const file = await (await ben.get('/api/account/export')).json();
		expect(file).toMatchObject({
			messages: [{ events: [{}, {}, { what: 'named', by: 'you', name: 'Name 6' }] }]
		});
	});

	it('can report the chat’s name, which an admin takes down everywhere', async () => {
		const { ann, ben, dan, chat } = await chatOfThree();
		await done(ann, 'name', { chat, name: 'Rude words' });
		expect(await testEnv.DATA!.messageSeenBy(ben.id, chat, CHANNEL_NAME_LINE)).toBe('Rude words');
		expect(await testEnv.DATA!.messageSeenBy(dan.id, chat, CHANNEL_NAME_LINE)).toBeUndefined();
		await testEnv.DATA!.takeDownMessage(chat, CHANNEL_NAME_LINE);
		expect((await asked(ben, chat))?.name).toBe('');
		expect(JSON.stringify(await open(ben, chat))).not.toContain('Rude');
	});
});

describe("a group's chat", () => {
	it('says who joins and leaves it, but not that someone from before left', async () => {
		const [ann, ben] = await Promise.all([newPerson(), newPerson()]);
		const chat = await groupChat(ann, [ben]);
		const kinds = async () =>
			(await open(ann, chat)).lines.map(({ from, event }) => [from, event?.kind]);
		expect(await kinds()).toEqual([
			[ann.id, 'joined'],
			[ben.id, 'joined']
		]);
		await done(ben, 'leave', { chat });
		expect((await kinds()).at(-1)).toEqual([ben.id, 'left']);
		await done(ben, 'answer', { chat, join: true });
		const stub = testEnv.ACCOUNT_CHATS.get(testEnv.ACCOUNT_CHATS.idFromName(chat));
		await runInDurableObject(stub, (_room: AccountChatRoom, state) =>
			state.storage.sql.exec('DELETE FROM line WHERE sender = ?', ben.id)
		);
		await done(ben, 'leave', { chat });
		expect(await kinds()).toEqual([[ann.id, 'joined']]);
	});

	it('takes in a member only when they say yes, and lets them leave it but not the group', async () => {
		const [ann, ben] = await Promise.all([newPerson(), newPerson()]);
		const chat = groupChatId(await newGroup(ann, [ben]));
		await done(ann, 'answer', { chat, join: true });
		await say(ann, chat, 'Tables at six');
		const [seen] = await list(ben);
		expect(seen).toMatchObject({ id: chat, notJoined: true, unread: 0, members: 1 });
		expect(seen.last).toBeUndefined();
		expect((await act(ben, 'open', { chat })).status).toBe(404);
		expect((await act(ben, 'send', { chat, text: 'Hi' })).status).toBe(404);
		await done(ben, 'answer', { chat, join: true });
		expect(await texts(ben, chat)).toEqual(['Tables at six']);
		await done(ben, 'leave', { chat });
		expect((await list(ben))[0]).toMatchObject({ id: chat, notJoined: true });
	});

	it('shows nothing from someone a member blocks', async () => {
		const [ann, ben] = await Promise.all([newPerson(), newPerson()]);
		const chat = await groupChat(ann, [ben]);
		const { id: line } = await say(ann, chat, 'Hello');
		expect((await act(ann, 'block', { chat, line })).status).toBe(404);
		await done(ann, 'pin', { chat, line, on: true });
		await done(ben, 'block', { chat, line });
		expect(await texts(ben, chat)).toEqual([]);
		expect((await open(ben, chat)).pins).toEqual([]);
		expect((await list(ben))[0].last).toBeUndefined();
	});

	it('is for its members, friends or not, and for nobody else', async () => {
		const [ann, ben, cat] = await Promise.all([newPerson(), newPerson(), newPerson()]);
		const chat = await groupChat(ann, [ben]);
		expect((await list(ben))[0]).toMatchObject({
			id: chat,
			name: 'Cafe',
			kind: 'group',
			members: 2
		});
		await say(ben, chat, 'Tables at six');
		expect(await texts(ann, chat)).toEqual(['Tables at six']);
		expect((await act(cat, 'open', { chat })).status).toBe(404);
		expect((await act(cat, 'send', { chat, text: 'Hi' })).status).toBe(404);
	});

	it('stays with the group when its owner leaves, and goes with a deleted group', async () => {
		const [ann, ben] = await Promise.all([newPerson(), newPerson()]);
		const chat = await groupChat(ann, [ben]);
		const { id: anns } = await say(ann, chat, 'I am off');
		const code = chat.slice(groupChatId('').length);
		await ann.post('/api/friends/groups/leave', { code });
		expect((await act(ann, 'open', { chat })).status).toBe(404);
		// Ben owns the group now, and with it the chat.
		await done(ben, 'delete', { chat, line: anns });
		expect(await texts(ben, chat)).toEqual([]);
		await say(ben, chat, 'Just me');
		await ben.post('/api/friends/groups/leave', { code });
		expect((await act(ben, 'open', { chat })).status).toBe(404);
		const stub = testEnv.ACCOUNT_CHATS.get(testEnv.ACCOUNT_CHATS.idFromName(chat));
		const left = await runInDurableObject(stub, (_room: AccountChatRoom, state) =>
			state.storage.sql.exec('SELECT id FROM line').toArray()
		);
		expect(left).toEqual([]);
	});

	it('lets its owner delete any line and turn the chat off', async () => {
		const [ann, ben] = await Promise.all([newPerson(), newPerson()]);
		const chat = await groupChat(ann, [ben]);
		const { id: bens } = await say(ben, chat, 'Rude');
		const { id: anns } = await say(ann, chat, 'Please stop');
		expect((await act(ben, 'delete', { chat, line: anns })).status).toBe(404);
		await done(ann, 'delete', { chat, line: bens });
		expect(await texts(ben, chat)).toEqual(['Please stop']);
		expect((await act(ben, 'switch', { chat, off: true })).status).toBe(404);
		await done(ann, 'switch', { chat, off: true });
		expect((await act(ben, 'send', { chat, text: 'Hi' })).status).toBe(409);
		expect((await list(ben))[0].closed).toBe('off');
	});

	it('is closed to someone removed, who says yes to it again on coming back', async () => {
		const [ann, ben] = await Promise.all([newPerson(), newPerson()]);
		const chat = await groupChat(ann, [ben]);
		const code = groupOfChat(chat)!;
		await say(ben, chat, 'Hello');
		await ann.post('/api/friends/groups/remove', { code, id: ben.id });
		expect((await act(ben, 'open', { chat })).status).toBe(404);
		expect(await texts(ann, chat)).toEqual(['Hello']);
		// Back in the group, they say yes to its chat again.
		await ben.post('/api/friends/groups/join', { code });
		await ann.post('/api/friends/groups/approve', { code, id: ben.id });
		await ben.get('/api/friends/groups');
		expect((await list(ben))[0].notJoined).toBe(true);
	});
});

describe("a group's channels", () => {
	/** Ann's group with Ben in its chat, and a second channel. */
	async function withChannel(): Promise<{ ann: Person; ben: Person; chat: string; games: string }> {
		const [ann, ben] = await Promise.all([newPerson(), newPerson()]);
		const chat = await groupChat(ann, [ben]);
		const { chats } = await done<MessagesResponse>(ann, 'add-channel', { chat, name: 'games' });
		return { ann, ben, chat, games: chats[0].channels![1].id };
	}

	it('are added, renamed and deleted by the owner alone, and the first one stays', async () => {
		const { ann, ben, chat, games } = await withChannel();
		expect((await act(ben, 'add-channel', { chat, name: 'mine' })).status).toBe(404);
		expect((await act(ben, 'rename-channel', { chat: games, name: 'mine' })).status).toBe(404);
		expect((await act(ben, 'delete-channel', { chat: games })).status).toBe(404);
		expect((await act(ann, 'add-channel', { chat, name: ' Games ' })).status).toBe(409);
		expect((await act(ann, 'add-channel', { chat, name: ' ' })).status).toBe(404);
		await done(ann, 'rename-channel', { chat, name: 'lobby' });
		await done(ann, 'rename-channel', { chat: games, name: 'sunday games' });
		expect((await list(ben))[0].channels).toEqual([
			{ id: chat, name: 'lobby', unread: 0 },
			{ id: games, name: 'sunday games', unread: 0 }
		]);
		expect((await act(ann, 'delete-channel', { chat })).status).toBe(404);
		await say(ben, games, 'Who is in?');
		await done(ann, 'delete-channel', { chat: games });
		expect((await act(ben, 'open', { chat: games })).status).toBe(404);
		expect((await list(ben))[0].last).toBeUndefined();
		// The next channel has nothing of the deleted one, its id included.
		const { chats } = await done<MessagesResponse>(ann, 'add-channel', { chat, name: 'games' });
		const next = chats[0].channels![1].id;
		expect(next).not.toBe(games);
		expect(await texts(ben, next)).toEqual([]);
	});

	it('keep their lines and what is unread apart', async () => {
		const { ann, ben, chat, games } = await withChannel();
		await say(ann, chat, 'Hello');
		const { id: line } = await say(ann, games, 'Who is in?');
		await say(ann, games, 'Sunday at six');
		const [seen] = await list(ben);
		expect(seen).toMatchObject({ id: chat, unread: 3, lastIn: games });
		expect(seen.last?.text).toBe('Sunday at six');
		expect(seen.channels!.map((channel) => channel.unread)).toEqual([1, 2]);
		expect(await texts(ben, games)).toEqual(['Who is in?', 'Sunday at six']);
		expect((await list(ben))[0].channels!.map((channel) => channel.unread)).toEqual([1, 0]);
		expect(await texts(ben, chat)).toEqual(['Hello']);
		// A line is changed only in the channel it is in.
		expect((await act(ann, 'edit', { chat, line, text: 'Hi' })).status).toBe(404);
		expect((await act(ann, 'delete', { chat, line })).status).toBe(404);
		expect((await act(ann, 'pin', { chat, line, on: true })).status).toBe(404);
		await done(ann, 'pin', { chat: games, line, on: true });
		expect((await open(ben, games)).pins.map((pin) => pin.id)).toEqual([line]);
		expect((await open(ben, chat)).pins).toEqual([]);
	});

	it('are for those in the chat, also one added later, and leaving leaves them all', async () => {
		const { ann, ben, chat, games } = await withChannel();
		const cat = await newPerson();
		expect((await act(cat, 'open', { chat: games })).status).toBe(404);
		expect((await act(ben, 'open', { chat: `${chat}.99` })).status).toBe(404);
		await done(ben, 'mute', { chat: games, on: true });
		await done(ben, 'leave', { chat });
		expect((await act(ben, 'open', { chat: games })).status).toBe(404);
		expect((await list(ben))[0].channels).toBeUndefined();
		// What they muted was forgotten.
		await done(ben, 'answer', { chat, join: true });
		expect((await list(ben))[0].channels![1].muted).toBeUndefined();
		await done(ann, 'switch', { chat, off: true });
		expect((await act(ann, 'send', { chat: games, text: 'Hi' })).status).toBe(409);
	});

	it('count nothing while muted, for the one who mutes', async () => {
		const { ann, ben, chat, games } = await withChannel();
		await done(ben, 'mute', { chat: games, on: true });
		await say(ann, chat, 'Hello');
		await say(ann, games, 'Who is in?');
		const [seen] = await list(ben);
		expect(seen).toMatchObject({ unread: 1, lastIn: chat, last: { text: 'Hello' } });
		expect(seen.channels![1]).toEqual({ id: games, name: 'games', unread: 0, muted: true });
		await done(ben, 'mute', { chat: games, on: false });
		expect((await list(ben))[0].unread).toBe(2);
	});

	it('are told once to someone who joined before their yes covered them', async () => {
		const { ann, ben, chat } = await withChannel();
		// Both joined through today's question, which says so.
		expect((await list(ann))[0].tellOfChannels).toBeUndefined();
		const stub = testEnv.ACCOUNT_CHATS.get(testEnv.ACCOUNT_CHATS.idFromName(chat));
		await runInDurableObject(stub, (_room: AccountChatRoom, state) =>
			state.storage.sql.exec('DELETE FROM knows_channels WHERE id = ?', ben.id)
		);
		expect((await list(ben))[0].tellOfChannels).toBe(true);
		await done(ben, 'know-channels', { chat });
		expect((await list(ben))[0].tellOfChannels).toBeUndefined();
	});

	it('are in what an account downloads, and go with it', async () => {
		const { ann, ben, games } = await withChannel();
		await say(ben, games, 'From Ben');
		await done(ben, 'mute', { chat: games, on: true });
		const file = await (await ben.get('/api/account/export')).text();
		expect(file).toContain('From Ben');
		expect(JSON.parse(file)).toMatchObject({
			messages: [{ muted: ['games'], messages: [{ text: 'From Ben', channel: 'games' }] }]
		});
		await testEnv.DATA!.forgetMessages(ben.id);
		expect(await texts(ann, games)).toEqual([]);
	});

	it('can be reported by name, which an admin takes down', async () => {
		const { ann, ben, chat, games } = await withChannel();
		expect(await testEnv.DATA!.messageSeenBy(ben.id, games, CHANNEL_NAME_LINE)).toBe('games');
		const stranger = await newPerson();
		expect(
			await testEnv.DATA!.messageSeenBy(stranger.id, games, CHANNEL_NAME_LINE)
		).toBeUndefined();
		await say(ann, games, 'Still here');
		await testEnv.DATA!.takeDownMessage(games, CHANNEL_NAME_LINE);
		expect((await list(ben))[0].channels).toMatchObject([{ id: chat }, { id: games, name: '' }]);
		expect(await texts(ben, games)).toEqual(['Still here']);
	});
});

describe("a thread on a message in a group's channel", () => {
	const threads = async (who: Device) => (await list(who))[0].threads ?? [];
	async function withThread() {
		const [ann, ben, cat] = await friends(3);
		const chat = await groupChat(ann, [ben, cat]);
		await done(ann, 'add-channel', { chat, name: 'rules' });
		const rules = `${chat}.1`;
		const root = await say(ann, rules, 'Is last call clear enough?');
		return { ann, ben, cat, chat, rules, root, thread: threadId(rules, root.id) };
	}

	it('starts with its first message, and is counted on the message and listed for everyone', async () => {
		const { ann, ben, cat, chat, rules, root, thread } = await withThread();
		expect(await open(ben, thread)).toMatchObject({ lines: [], root: { id: root.id }, on: rules });
		expect(await threads(ann)).toEqual([]);

		await say(ben, thread, 'Not to me');
		await say(cat, thread, 'Nor me');
		expect(await texts(ann, rules)).toEqual(['Is last call clear enough?']);
		expect((await open(ann, rules)).lines[0].replies).toEqual({ [ben.id]: 1, [cat.id]: 1 });
		expect(await threads(ann)).toEqual([
			{ id: thread, name: 'Is last call clear enough?', unread: 2, on: rules }
		]);
		expect((await list(ann))[0]).toMatchObject({ unread: 2, lastIn: thread });
		expect(await texts(ann, thread)).toEqual(['Not to me', 'Nor me']);
		expect((await list(ann))[0].unread).toBe(0);
		// Nobody arranges it, and it isn't a channel.
		expect((await list(ann))[0].channels?.map(({ id }) => id)).toEqual([chat, rules]);
		expect((await act(ann, 'rename-channel', { chat: thread, name: 'x' })).status).toBe(404);
		expect((await act(ann, 'delete-channel', { chat: thread })).status).toBe(404);
		expect((await act(ann, 'mute', { chat: thread, on: true })).status).toBe(404);
	});

	it('is only on a message, not on one in a thread, and only for those in the chat', async () => {
		const { ann, ben, chat, thread } = await withThread();
		const reply = await say(ben, thread, 'Not to me');
		const joined = (await open(ann, chat)).lines.find((line) => line.event)!;
		for (const line of [reply.id, joined.id, '999']) {
			expect((await act(ann, 'open', { chat: threadId(chat, line) })).status, line).toBe(404);
			expect((await act(ann, 'send', { chat: threadId(chat, line), text: 'x' })).status).toBe(404);
		}
		const outsider = await newPerson();
		expect((await act(outsider, 'open', { chat: thread })).status).toBe(404);
		expect((await act(outsider, 'send', { chat: thread, text: 'x' })).status).toBe(404);
	});

	it('stays without its message, and goes with its last message or its channel', async () => {
		const { ann, ben, rules, root, thread } = await withThread();
		const reply = await say(ben, thread, 'Not to me');
		await done(ann, 'delete', { chat: rules, line: root.id });
		expect(await threads(ben)).toMatchObject([{ id: thread, name: '' }]);
		expect((await open(ben, thread)).root).toBeUndefined();
		await done(ben, 'delete', { chat: thread, line: reply.id });
		expect(await threads(ben)).toEqual([]);
		const room = testEnv.ACCOUNT_CHATS.get(
			testEnv.ACCOUNT_CHATS.idFromName(chatAndChannel(thread).chat)
		);
		const kept = await runInDurableObject(room, (_: AccountChatRoom, { storage: { sql } }) => [
			...sql.exec('SELECT root FROM thread'),
			...sql.exec('SELECT id FROM seen WHERE channel < 0')
		]);
		expect(kept).toEqual([]);

		const other = await say(ann, rules, 'And this?');
		const gone = threadId(rules, other.id);
		await say(ben, gone, 'Fine');
		await done(ann, 'delete-channel', { chat: rules });
		expect(await threads(ben)).toEqual([]);
		expect((await act(ben, 'open', { chat: gone })).status).toBe(404);
	});

	it('leaves out whoever you block, and goes unlisted when nobody else wrote in it', async () => {
		const { ann, ben, cat, rules, thread } = await withThread();
		const { id: line } = await say(ben, thread, 'Not to me');
		await done(cat, 'block', { chat: thread, line });
		expect(await threads(cat)).toEqual([]);
		await say(ann, thread, 'Thanks');
		expect(await texts(cat, thread)).toEqual(['Thanks']);
		expect((await open(cat, rules)).lines[0].replies).toEqual({ [ann.id]: 1 });
		expect((await open(ann, rules)).lines[0].replies).toEqual({ [ann.id]: 1, [ben.id]: 1 });
	});

	it('is told of with the app closed by its channel, never by its message', async () => {
		const { ben, thread, root } = await withThread();
		const sent = await testEnv.DATA!.runMessages(ben.id, 'send', { chat: thread, text: 'No' });
		const push = 'push' in sent ? sent.push : undefined;
		expect(push?.message).toMatchObject({ chat: thread, channel: 'rules' });
		expect(JSON.stringify(push)).not.toContain(root.text.slice(0, 12));
	});

	it('is muted with its channel, and not named by someone you block', async () => {
		const { ann, ben, cat, rules, thread } = await withThread();
		await say(cat, thread, 'Nor me');
		await done(ben, 'mute', { chat: rules, on: true });
		expect(await threads(ben)).toMatchObject([{ unread: 0, muted: true }]);
		await cat.post('/api/friends/block', { id: ann.id });
		expect(await threads(cat)).toMatchObject([{ id: thread, name: '' }]);
		expect((await open(cat, thread)).root).toBeUndefined();
	});

	it('leaves the list a week after its last message, and is opened from its message', async () => {
		const { ann, ben, rules, thread } = await withThread();
		await say(ben, thread, 'Not to me');
		const room = testEnv.ACCOUNT_CHATS.get(
			testEnv.ACCOUNT_CHATS.idFromName(chatAndChannel(thread).chat)
		);
		await runInDurableObject(room, (_: AccountChatRoom, state) => {
			state.storage.sql.exec('UPDATE thread SET at = at - ?', THREAD_LISTED_MS);
		});
		expect(await threads(ann)).toEqual([]);
		expect((await open(ann, rules)).lines[0].replies).toEqual({ [ben.id]: 1 });
		expect(await texts(ann, thread)).toEqual(['Not to me']);
	});

	it('is in what an account downloads under its channel, and goes with the account', async () => {
		const { ben, thread, root } = await withThread();
		await say(ben, thread, 'Not to me');
		const data = await (await ben.get('/api/account/export')).text();
		expect(data).toContain('Not to me');
		expect(data).toContain('"channel":"rules"');
		expect(data).not.toContain(root.text);
	});

	it('has messages that can be reported, which an admin takes down', async () => {
		const { ann, ben, rules, root, thread } = await withThread();
		const reply = await say(ben, thread, 'Not to me');
		expect(await testEnv.DATA!.messageSeenBy(ann.id, thread, reply.id)).toBe('Not to me');
		expect(await testEnv.DATA!.messageAuthor(thread, reply.id)).toBe(ben.id);
		await testEnv.DATA!.takeDownMessage(thread, reply.id);
		expect(await texts(ann, thread)).toEqual([]);
		expect((await open(ann, rules)).lines[0]).toMatchObject({ id: root.id });
		expect((await open(ann, rules)).lines[0].replies).toBeUndefined();
	});
});

describe("a group's voice channels", () => {
	it('are sorted with its other channels, and nothing is written in them', async () => {
		const [ann, ben] = await Promise.all([newPerson(), newPerson()]);
		const chat = await groupChat(ann, [ben]);
		expect((await act(ben, 'add-channel', { chat, name: 'Lounge', voice: true })).status).toBe(404);
		await done(ann, 'add-channel', { chat, name: 'Lounge', voice: true });
		const [{ channels }] = await list(ben);
		expect(channels!.map(({ name, voice }) => [name, voice])).toEqual([
			['', undefined],
			['Lounge', true]
		]);
		const lounge = channels![1].id;
		expect((await act(ann, 'add-channel', { chat, name: 'lounge' })).status).toBe(409);
		for (const [action, body] of [
			['open', {}],
			['send', { text: 'Hello?' }],
			['mute', { on: true }]
		] as const) {
			expect((await act(ben, action, { chat: lounge, ...body })).status, action).toBe(404);
		}
		await done(ann, 'rename-channel', { chat: lounge, name: 'Table one' });
		await done(ann, 'arrange', {
			chat,
			layout: [{ heading: null, channels: [lounge, chat] }]
		});
		expect((await list(ben))[0].channels!.map(({ name }) => name)).toEqual(['Table one', '']);
		await done(ann, 'delete-channel', { chat: lounge });
		expect((await list(ben))[0].channels).toHaveLength(1);
	});

	it('have a limit of their own', async () => {
		const ann = await newPerson();
		const chat = await groupChat(ann, []);
		for (let i = 0; i < MAX_VOICE_CHANNELS; i++)
			await done(ann, 'add-channel', { chat, name: `Voice ${i}`, voice: true });
		expect((await act(ann, 'add-channel', { chat, name: 'Extra', voice: true })).status).toBe(409);
		await done(ann, 'add-channel', { chat, name: 'Extra' });
	});
});

describe("a group's headings", () => {
	/** Ann's group with Ben in its chat, a second channel, and two headings. */
	async function withHeadings() {
		const [ann, ben] = await Promise.all([newPerson(), newPerson()]);
		const chat = await groupChat(ann, [ben]);
		await done(ann, 'add-channel', { chat, name: 'games' });
		await done(ann, 'add-heading', { chat, name: 'Play' });
		await done(ann, 'add-heading', { chat, name: 'Talk' });
		const [{ channels, headings }] = await list(ben);
		return { ann, ben, chat, games: channels![1].id, play: headings![0].id, talk: headings![1].id };
	}
	const layout = async (who: Device) => {
		const [{ channels, headings = [] }] = await list(who);
		return [
			headings.map(({ name }) => name),
			channels!.map(({ id, heading }) => [chatAndChannel(id).channel, heading])
		];
	};

	it('are added, renamed, arranged and deleted by the owner alone', async () => {
		const { ann, ben, chat, games, play, talk } = await withHeadings();
		const order = [
			{ heading: talk, channels: [games, chat] },
			{ heading: play, channels: [] }
		];
		for (const [action, body] of [
			['add-heading', { name: 'Mine' }],
			['rename-heading', { heading: play, name: 'Mine' }],
			['delete-heading', { heading: play }],
			['arrange', { layout: order }]
		] as const) {
			expect((await act(ben, action, { chat, ...body })).status, action).toBe(404);
		}
		expect(await layout(ben)).toEqual([
			['Play', 'Talk'],
			[
				[0, undefined],
				[1, undefined]
			]
		]);
		expect((await act(ann, 'add-heading', { chat, name: ' play ' })).status).toBe(409);
		expect((await act(ann, 'add-heading', { chat, name: ' ' })).status).toBe(404);
		expect((await act(ann, 'rename-heading', { chat, heading: talk, name: 'Play' })).status).toBe(
			409
		);
		expect((await act(ann, 'rename-heading', { chat, heading: 99, name: 'New' })).status).toBe(404);
		expect((await act(ann, 'arrange', { chat, layout: 'x' })).status).toBe(404);
		await done(ann, 'rename-heading', { chat, heading: talk, name: 'Chatter' });
		await done(ann, 'arrange', { chat, layout: order });
		expect(await layout(ben)).toEqual([
			['Chatter', 'Play'],
			[
				[1, talk],
				[0, talk]
			]
		]);
		// A deleted heading leaves its channels, and a new one goes last.
		await done(ann, 'delete-heading', { chat, heading: talk });
		await done(ann, 'add-channel', { chat, name: 'later' });
		await done(ann, 'add-heading', { chat, name: 'Last' });
		expect(await layout(ben)).toEqual([
			['Play', 'Last'],
			[
				[1, undefined],
				[0, undefined],
				[2, undefined]
			]
		]);
	});

	it('are only so many, and go with the group', async () => {
		const { ann, chat } = await withHeadings();
		for (let n = 3; n <= MAX_HEADINGS; n++) await done(ann, 'add-heading', { chat, name: `H${n}` });
		expect((await act(ann, 'add-heading', { chat, name: 'More' })).status).toBe(409);
		const code = groupOfChat(chat)!;
		expect((await ann.post('/api/friends/groups/delete', { code })).status).toBe(200);
		const stub = testEnv.ACCOUNT_CHATS.get(testEnv.ACCOUNT_CHATS.idFromName(chat));
		await runInDurableObject(stub, (_room: AccountChatRoom, state) =>
			expect(state.storage.sql.exec('SELECT 1 FROM heading').toArray()).toEqual([])
		);
	});

	it('can be reported by name, which an admin takes down', async () => {
		const { ben, chat, play } = await withHeadings();
		const line = headingLine(play);
		expect(await testEnv.DATA!.messageSeenBy(ben.id, chat, line)).toBe('Play');
		const stranger = await newPerson();
		expect(await testEnv.DATA!.messageSeenBy(stranger.id, chat, line)).toBeUndefined();
		expect(await testEnv.DATA!.messageAuthor(chat, line)).toBeUndefined();
		await testEnv.DATA!.takeDownMessage(chat, line);
		expect((await list(ben))[0].headings).toEqual([
			{ id: play, name: '' },
			{ id: expect.any(Number), name: 'Talk' }
		]);
	});
});

describe('an account', () => {
	it('downloads what it wrote, not what others did', async () => {
		const [ann, ben] = await friends(2);
		const chat = await startChat(ann, [ben]);
		await say(ann, chat, 'From Ann');
		await say(ben, chat, 'From Ben');
		const file = await (await ann.get('/api/account/export')).text();
		expect(file).toContain('From Ann');
		expect(file).not.toContain('From Ben');
	});

	it('takes everything it wrote with it when deleted, also from chats it left', async () => {
		const [ann, ben, cat] = await friends(3);
		const pair = await startChat(ann, [ben]);
		await say(ann, pair, 'To Ben');
		const several = await startChat(ann, [ben, cat]);
		await done(ben, 'answer', { chat: several, join: true });
		await say(ann, several, 'To both');
		await say(ben, several, 'From Ben');
		await done(ann, 'leave', { chat: several });
		expect(await texts(ben, several)).toEqual(['To both', 'From Ben']);
		expect((await ann.delete('/api/account')).status).toBe(200);
		expect(await texts(ben, several)).toEqual(['From Ben']);
		expect((await list(ben)).map((chat) => chat.id)).toEqual([several]);
	});
});

describe('an open app', () => {
	async function listen(who: Device): Promise<LiveEvent[]> {
		const answer = await who.get(MESSAGES_LIVE_API, { Upgrade: 'websocket', Origin: SITE });
		expect(answer.status).toBe(101);
		const events: LiveEvent[] = [];
		answer.webSocket!.accept();
		answer.webSocket!.addEventListener('message', (event) =>
			events.push(JSON.parse(event.data as string) as LiveEvent)
		);
		return events;
	}

	it('is told of new lines as they are sent, and nobody outside the chat is', async () => {
		const [ann, ben, cat] = await friends(3);
		const chat = await startChat(ann, [ben]);
		const [bens, cats] = await Promise.all([listen(ben), listen(cat)]);
		await say(ann, chat, 'Now');
		await expect.poll(() => bens).toMatchObject([{ type: 'line', chat, line: { text: 'Now' } }]);
		expect(cats).toEqual([]);
	});

	it('is told of a message in a thread, and how many its message has now', async () => {
		const [ann, ben] = await friends(2);
		const chat = await groupChat(ann, [ben]);
		const { id: line } = await say(ann, chat, 'Is last call clear?');
		await open(ben, chat);
		const thread = threadId(chat, line);
		const bens = await listen(ben);
		const reply = await say(ann, thread, 'Not to me');
		await done(ann, 'delete', { chat: thread, line: reply.id });
		await expect
			.poll(() => bens)
			.toMatchObject([
				{ type: 'line', chat: thread, line: { text: 'Not to me' } },
				{ type: 'line', chat, line: { id: line, replies: { [ann.id]: 1 } }, by: { id: ann.id } },
				{ type: 'deleted', chat: thread, line: reply.id },
				{ type: 'line', chat, line: { id: line } }
			]);
		expect(bens[3]).not.toHaveProperty('line.replies');
	});

	it('is told who types, in the chats they are in, and nothing of it is kept', async () => {
		const [ann, ben, cat] = await friends(3);
		const chat = await startChat(ann, [ben]);
		const [anns, bens, cats] = await Promise.all([listen(ann), listen(ben), listen(cat)]);
		await done(ann, 'typing', { chat });
		await done(ann, 'typing', { chat });
		await done(ann, 'typing', { chat, stop: true });
		await done(ann, 'send', { chat, text: 'Now' });
		await expect.poll(() => bens.map((event) => event.type)).toEqual(['typing', 'typing', 'line']);
		expect(bens[1]).toMatchObject({ stop: true });
		expect(bens[0]).toMatchObject({ type: 'typing', chat, by: { id: ann.id, username: ann.name } });
		expect(anns.filter((event) => event.type === 'typing')).toEqual([]);
		expect(cats).toEqual([]);
		expect(await texts(ben, chat)).toEqual(['Now']);
	});

	it('is told nothing by someone suspended, who can’t send what they type', async () => {
		const [ann, ben] = await friends(2);
		const chat = await startChat(ann, [ben]);
		const bens = await listen(ben);
		const now = Date.now();
		const user = testEnv.ACCOUNT_USERS.get(testEnv.ACCOUNT_USERS.idFromName(ann.id));
		await user.moderate({
			suspend: { until: now + 60_000, at: now, rule: REPORT_RULES[0], reason: 'Spam' }
		});
		await done(ann, 'typing', { chat });
		expect((await act(ann, 'send', { chat, text: 'Hi' })).status).toBe(403);
		await say(ben, chat, 'Hello?');
		await expect.poll(() => bens.map((event) => event.type)).toContain('line');
		expect(bens.filter((event) => event.type === 'typing')).toEqual([]);
	});

	it('is told nothing by someone outside the chat, or blocked', async () => {
		const [ann, ben, cat] = await friends(3);
		const chat = await startChat(ann, [ben]);
		const bens = await listen(ben);
		expect((await act(cat, 'typing', { chat })).status).toBe(404);
		expect((await ben.post('/api/friends/block', { id: ann.id })).status).toBe(200);
		expect((await act(ann, 'typing', { chat })).status).not.toBe(200);
		expect(bens.filter((event) => event.type === 'typing')).toEqual([]);
	});

	it('is opened only by a signed-in page of ours', async () => {
		const ann = await newPerson();
		const upgrade = { Upgrade: 'websocket' };
		expect((await ann.get(MESSAGES_LIVE_API, upgrade)).status).toBe(404);
		expect(
			(await ann.get(MESSAGES_LIVE_API, { ...upgrade, Origin: 'https://example.com' })).status
		).toBe(403);
		expect((await new Device().get(MESSAGES_LIVE_API, { ...upgrade, Origin: SITE })).status).toBe(
			401
		);
	});
});

describe('new messages with the app closed', () => {
	const address = (n: number) => ({
		endpoint: `https://fcm.googleapis.com/fcm/send/${n}`,
		keys: { p256dh: `B${'A'.repeat(86)}`, auth: 'A'.repeat(22) }
	});
	const line = (from: Person, chat: string): NewLine => ({
		from: from.id,
		message: { type: 'account-message', from: from.name, name: '', chat }
	});
	const told = async (from: Person, chat: string, open: Person[] = []) =>
		(
			await pushDevices(
				testEnv as unknown as MessagesEnv,
				line(from, chat),
				open.map((person) => person.id)
			)
		).map(([account]) => account);
	const wants = async (who: Person, chat: string, n: number) => {
		const on = { on: true, address: address(n), kind: 'messages' };
		expect((await who.put('/api/friends/push', on)).status).toBe(200);
		await done(who, 'notify', { chat, on: true });
	};

	it('go to those who asked, once until they read the chat, and to nobody with the app open', async () => {
		const [ann, bob, cat] = await friends(3);
		const chat = await startChat(ann, [bob, cat]);
		// Asked in, but not in it yet: nothing to turn on.
		expect((await act(bob, 'notify', { chat, on: true })).status).toBe(404);
		for (const who of [bob, cat]) await done(who, 'answer', { chat, join: true });
		await say(ann, chat, 'Friday?');
		expect(await told(ann, chat)).toEqual([]);

		await wants(bob, chat, 1);
		expect((await list(bob))[0].notify).toBe(true);
		expect((await list(cat))[0].notify).toBeUndefined();
		expect(await told(ann, chat, [bob])).toEqual([]);
		expect(await told(bob, chat)).toEqual([]);
		expect(await told(ann, chat)).toEqual([bob.id]);
		expect(await told(ann, chat)).toEqual([]);
		await open(bob, chat);
		expect(await told(ann, chat)).toEqual([bob.id]);

		await done(bob, 'notify', { chat, on: false });
		await open(bob, chat);
		expect(await told(ann, chat)).toEqual([]);
	});

	it('leave out a muted channel, whoever blocks the writer, and whoever left', async () => {
		const [ann, bob] = await friends(2);
		const chat = groupChatId(await newGroup(ann, [bob]));
		for (const who of [ann, bob]) await done(who, 'answer', { chat, join: true });
		await done(ann, 'add-channel', { chat, name: 'rules' });
		await wants(bob, chat, 2);
		await done(bob, 'mute', { chat: `${chat}.1`, on: true });
		expect(await told(ann, `${chat}.1`)).toEqual([]);
		expect(await told(ann, chat)).toEqual([bob.id]);

		await open(bob, chat);
		const { id } = await say(ann, chat, 'Hello');
		await done(bob, 'block', { chat, line: id });
		expect(await told(ann, chat)).toEqual([]);

		await done(bob, 'leave', { chat });
		await done(bob, 'answer', { chat, join: true });
		expect((await list(bob)).find((each) => each.id === chat)?.notify).toBeUndefined();
	});
});

describe('cards', () => {
	const sendCard = (who: Device, chat: string, card: object) => act(who, 'send', { chat, card });
	const openCard = async (who: Device, chat: string, line: string) =>
		(await done<object>(who, 'open-card', { chat, line })) as object;

	it('send a script or a Workshop item, and say where they lead only when opened', async () => {
		const [ann, bob, cat] = await friends(3);
		const chat = await startChat(ann, [bob]);
		const hash = `#s=${'a'.repeat(20_000)}`;
		const sent = await sendCard(ann, chat, {
			kind: 'script',
			title: ' Lanterns  Out ',
			target: hash
		});
		const { line } = (await sent.json()) as SentLine;
		expect(line).toMatchObject({ text: 'Lanterns Out', card: 'script' });
		expect(JSON.stringify((await open(bob, chat)).lines)).not.toContain('aaaa');
		expect(await openCard(bob, chat, line.id)).toEqual({ kind: 'script', target: hash });
		expect((await act(cat, 'open-card', { chat, line: line.id })).status).toBe(404);
		await act(bob, 'pin', { chat, line: line.id, on: true });
		expect((await open(ann, chat)).pins).toMatchObject([{ text: 'Lanterns Out', card: 'script' }]);
		// A card stays as it was sent, and a line of words leads nowhere.
		expect((await act(ann, 'edit', { chat, line: line.id, text: 'Other' })).status).toBe(404);
		const words = await say(ann, chat, 'Hello');
		expect((await act(bob, 'open-card', { chat, line: words.id })).status).toBe(404);

		const item = { kind: 'workshop', title: 'Fishbowl', target: 'abcdefghi1' };
		expect((await sendCard(bob, chat, item)).status).toBe(200);
		for (const bad of [
			{ ...item, target: 'https://example.com' },
			{ ...item, kind: 'link' },
			{ ...item, title: ' ' },
			{ kind: 'script', title: 'A', target: '#c=123456' }
		]) {
			expect((await sendCard(bob, chat, bad)).status).toBe(404);
		}

		await done(ann, 'delete', { chat, line: line.id });
		expect((await act(bob, 'open-card', { chat, line: line.id })).status).toBe(404);
	});

	it('invite to a live room, only from its Storyteller, until it closes', async () => {
		const [ann, bob] = await friends(2);
		const chat = await startChat(ann, [bob]);
		const { code } = await openRoom(ann);
		const card = { kind: 'invite', title: 'First Round', target: code };
		expect((await sendCard(bob, chat, card)).status).toBe(409);
		const { line } = (await (await sendCard(ann, chat, card)).json()) as SentLine;
		expect(JSON.stringify((await open(bob, chat)).lines)).not.toContain(code);
		expect(await openCard(bob, chat, line.id)).toEqual({ kind: 'invite', target: code });
		await runInDurableObject(testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code)), (_, state) =>
			state.storage.deleteAll()
		);
		expect(await openCard(bob, chat, line.id)).toEqual({ closed: true });
	});
});
