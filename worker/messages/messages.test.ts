import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import {
	groupChatId,
	groupOfChat,
	MESSAGES_API,
	MESSAGES_LIVE_API,
	messageActionApi,
	type LiveEvent,
	type MessageAction,
	type MessagesResponse,
	type OpenedChat,
	type SentLine,
	type StartedChat
} from '../../src/lib/features/messages/messages-protocol.ts';
import type { AccountChatRoom } from './chat.ts';
import { Device, SITE, signedIn, testEnv } from '../testing/client.ts';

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
	(await open(who, chat)).lines.map((line) => line.text);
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

	it('shows someone added later only what is sent from then on', async () => {
		const [ann, ben, cat, dan] = await friends(4);
		const chat = await startChat(ann, [ben, cat]);
		const { id: line } = await say(ann, chat, 'A surprise for Dan');
		expect((await act(ann, 'add', { chat, ids: [dan.id] })).status).toBe(200);
		await done(dan, 'answer', { chat, join: true });
		await say(ann, chat, 'Hi Dan');
		expect(await texts(dan, chat)).toEqual(['Hi Dan']);
		// Reacting would hand back the line.
		expect((await act(dan, 'react', { chat, line, emoji: '👍', on: true })).status).toBe(404);
		// Ben isn't a friend of someone Ann didn't add.
		const eve = await newPerson();
		expect((await act(ben, 'add', { chat, ids: [eve.id] })).status).toBe(404);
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
		const seen = await open(ben, chat);
		expect(seen.lines.map((l) => l.text)).toEqual(['Hello both']);
		expect(seen.lines[0].reactions).toEqual({});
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

describe("a group's chat", () => {
	/** A group whose members all said yes to its chat. */
	async function groupChat(owner: Person, members: Person[]): Promise<string> {
		const chat = groupChatId(await newGroup(owner, members));
		for (const one of [owner, ...members]) await done(one, 'answer', { chat, join: true });
		return chat;
	}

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
		await done(ben, 'block', { chat, line });
		expect(await texts(ben, chat)).toEqual([]);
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

	it('is opened only by a signed-in page of ours', async () => {
		const ann = await newPerson();
		const upgrade = { Upgrade: 'websocket' };
		expect((await ann.get(MESSAGES_LIVE_API, upgrade)).status).toBe(404);
		expect(
			(await ann.get(MESSAGES_LIVE_API, { ...upgrade, Origin: 'https://example.com' })).status
		).toBe(404);
		expect((await new Device().get(MESSAGES_LIVE_API, { ...upgrade, Origin: SITE })).status).toBe(
			401
		);
	});
});
