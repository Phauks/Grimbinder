/**
 * What an account may do with its messages (messages-protocol.ts). It runs in the shared data
 * Worker, beside the chats, the friend books and the groups, so one request from the app is one
 * call over the service binding, however many chats an account has: a request may make at most
 * 32 of those (developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/).
 *
 * Who may write to whom:
 * - A chat with one other person: friends, and neither blocks the other. Blocking also takes the
 *   chat out of the blocker's list; the blocked one sees only that they aren't friends.
 * - A chat with several: each was asked in by a friend and said yes, sees what was sent from then
 *   on, and may leave. Someone they block is left out of what they see.
 * - A group's chat: the members who said yes to it, friends or not, while its owner has it on.
 *   Being in the group doesn't put anyone in its chat, and leaving the chat isn't leaving the group.
 *   Its owner may add channels to it: the one yes covers all of them, also those added later, and
 *   everything a chat's end does (leaving, deleting, downloading) it does in every channel.
 */
import { cleanChatText, cleanReaction } from '../../src/lib/core/sync/room-chat.ts';
import type { ChatLine } from '../../src/lib/core/sync/chat-lines.ts';
import type { MessagePushMessage } from '../../src/lib/core/sync/message-push.ts';
import type { PushAddress } from '../../src/lib/core/sync/web-push.ts';
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';
import {
	inviteOver,
	readCard,
	type OpenedCard
} from '../../src/lib/features/messages/cards-protocol.ts';
import {
	channelId,
	chatAndChannel,
	groupChatId,
	groupOfChat,
	MAX_CHANNEL_NAME,
	MAX_CHANNELS,
	MAX_CHAT_PEOPLE,
	MAX_CHATS,
	MAX_PINS,
	normaliseChatName,
	type AccountChat,
	type ChatClosed,
	type ChatKind,
	type ChatPerson,
	type LiveEvent,
	type MessageAction,
	type MessagesResponse,
	type OpenedChat,
	type SentLine,
	type StartedChat
} from '../../src/lib/features/messages/messages-protocol.ts';
import { CHANNEL_NAME_LINE } from '../../src/lib/features/reports/reports-protocol.ts';
import { withoutBlocked } from '../../src/lib/features/messages/blocked.ts';
import { userStub, type AccountEnv } from '../account/objects.ts';
import type { FriendBook } from '../friends/book.ts';
import type { FriendGroup } from '../friends/group.ts';
import { friendGroup } from '../friends/groups.ts';
import { blockAccount, eitherBlocks, friendBook } from '../friends/routes.ts';
import type { AccountChatRoom, Channel, ChatMember } from './chat.ts';

export interface MessagesEnv extends AccountEnv {
	ACCOUNT_CHATS: DurableObjectNamespace<AccountChatRoom>;
	FRIEND_BOOKS: DurableObjectNamespace<FriendBook>;
	FRIEND_GROUPS: DurableObjectNamespace<FriendGroup>;
}

/** Something to tell the open apps of these accounts. */
export interface Tell {
	to: string[];
	event: LiveEvent;
}

/** A new line to push to those whose app is closed (pushDevices). */
export interface NewLine {
	from: string;
	message: MessagePushMessage;
}

/** An account and the devices it gets new messages on. */
export type AccountDevices = [account: string, devices: PushAddress[]];

export type MessagesAnswer =
	| { ok: true; body: unknown; tell?: Tell; push?: NewLine }
	| { ok: false; status: number; error: string };

const NOT_FOUND: MessagesAnswer = { ok: false, status: 404, error: 'Not found' };
const CLOSED: MessagesAnswer = { ok: false, status: 409, error: 'This chat is closed.' };

/**
 * A group's new lines go at once to members who opened its chat in the last week; the others see
 * them when they next open the app. A group holds up to 500 people.
 */
const RECENT_READER_MS = 7 * 24 * 60 * 60 * 1000;

function chatRoom(env: MessagesEnv, id: string): DurableObjectStub<AccountChatRoom> {
	return env.ACCOUNT_CHATS.get(env.ACCOUNT_CHATS.idFromName(id));
}

/** The one chat of two people, whoever starts it. */
async function pairChatId(a: string, b: string): Promise<string> {
	return `p-${(await sha256Hex([a, b].sort().join(' '))).slice(0, 40)}`;
}

/** A chat as `me` stands in it. Undefined when it isn't theirs to see. */
interface Place {
	id: string;
	/** The channel asked for, in a group's chat; else 0. */
	channel: number;
	/** That channel's id, or the chat's own (channelId): what an open app knows its lines by. */
	thread: string;
	channels: Channel[];
	chat: DurableObjectStub<AccountChatRoom>;
	kind: ChatKind;
	name: string;
	off: boolean;
	/** They started the group. */
	owner: boolean;
	/** They said yes to it. Until then they get nothing said in it. */
	joined: boolean;
	/** The friend who asked them in, until they answer. */
	askedBy?: string;
	/** They see lines from here on. */
	since: number;
	/** When they joined or were asked: in a channel they never opened, lines since are unread. */
	came: number;
	/** Everyone in it or asked, `me` included; for a group, the members who joined its chat. */
	members: ChatMember[];
}

async function placeOf(env: MessagesEnv, me: string, thread: string): Promise<Place | undefined> {
	const { chat: id, channel } = chatAndChannel(thread);
	const chat = chatRoom(env, id);
	const code = groupOfChat(id);
	if (code !== undefined) {
		const group = friendGroup(env, code);
		const [info, ids, held] = await Promise.all([group.info(), group.members(), chat.info()]);
		if (!info || !ids.includes(me)) return undefined;
		const channels = held?.channels ?? [{ id: 0, name: '' }];
		if (!channels.some((each) => each.id === channel)) return undefined;
		const mine = held?.members.find((member) => member.id === me);
		return {
			id,
			channel,
			thread,
			channels,
			chat,
			kind: 'group',
			name: info.name,
			off: held?.off ?? false,
			owner: info.owner === me,
			joined: !!mine,
			since: 0,
			came: mine?.since ?? 0,
			members: held?.members.filter((member) => ids.includes(member.id)) ?? []
		};
	}
	const info = await chat.info();
	const mine = info?.members.find((member) => member.id === me);
	if (!info || !mine) return undefined;
	return {
		id,
		channel,
		thread,
		channels: info.channels,
		chat,
		kind: info.kind,
		name: info.name,
		off: info.off,
		owner: false,
		joined: mine.state === 'in',
		...(mine.state === 'asked' && mine.by ? { askedBy: mine.by } : {}),
		since: mine.since,
		came: mine.since,
		members: info.members
	};
}

const othersIn = (place: Place, me: string) =>
	place.members.filter((member) => member.id !== me).map((member) => member.id);

/** Whether two accounts are in one room now; never says so of someone who hides being on. */
async function inSameRoom(env: MessagesEnv, mine: string[], other: string): Promise<boolean> {
	if (!mine.length) return false;
	const theirs = await friendBook(env, other).rooms(Date.now());
	return theirs.some((code) => mine.includes(code));
}

/** Why `me` can't write in the chat now; undefined when they can. */
async function closedFor(
	env: MessagesEnv,
	me: string,
	place: Place
): Promise<ChatClosed | undefined> {
	if (place.off) return 'off';
	if (place.kind !== 'pair') return undefined;
	const [other] = othersIn(place, me);
	if (!other) return 'not-friends';
	const book = friendBook(env, me);
	const [relation, blocked, rooms] = await Promise.all([
		book.relationTo(other),
		eitherBlocks(env, me, other),
		book.rooms(Date.now())
	]);
	if (!relation.friend || blocked) return 'not-friends';
	return (await inSameRoom(env, rooms, other)) ? 'same-room' : undefined;
}

async function person(env: MessagesEnv, id: string): Promise<ChatPerson> {
	const user = await userStub(env, id).profile();
	return { id, username: user?.username ?? null, icon: user?.icon ?? null };
}

/** People by id, each looked up once. */
function peopleOf(env: MessagesEnv, ids: Iterable<string>): Promise<ChatPerson[]> {
	return Promise.all([...new Set(ids)].map((id) => person(env, id)));
}

const blockedBy = async (env: MessagesEnv, me: string): Promise<Set<string>> =>
	new Set((await friendBook(env, me).contents(Date.now())).blocked.map(({ id }) => id));

/** Every chat of `me`, the newest first. */
export async function listChats(env: MessagesEnv, me: string): Promise<MessagesResponse> {
	const book = friendBook(env, me);
	const now = Date.now();
	const [links, ids, groups, rooms] = await Promise.all([
		book.contents(now),
		book.chats(),
		book.groups(),
		book.rooms(now)
	]);
	const friends = new Set(links.friends.map(({ id }) => id));
	const hidden = new Set(links.blocked.map(({ id }) => id));
	const describe = async (id: string): Promise<[number, AccountChat] | undefined> => {
		const place = await placeOf(env, me, id);
		if (!place) {
			if (!groupOfChat(id)) await book.dropChat(id);
			return undefined;
		}
		const others = othersIn(place, me);
		if (place.kind === 'pair' && others.some((other) => hidden.has(other))) return undefined;
		if (place.askedBy !== undefined && hidden.has(place.askedBy)) return undefined;
		const [people, summary, sameRoom] = await Promise.all([
			place.kind === 'group' ? [] : peopleOf(env, others),
			place.joined ? place.chat.summary(me, [...hidden], place.since, place.came) : undefined,
			place.kind === 'pair' && inSameRoom(env, rooms, others[0])
		]);
		const last = summary?.last;
		const channels =
			summary?.channels ??
			place.channels.map((channel) => ({ ...channel, unread: 0, muted: false }));
		const waiting = place.members.filter((m) => m.state === 'asked').map((m) => m.id);
		const closed: ChatClosed | undefined = place.off
			? 'off'
			: place.kind === 'pair' && !friends.has(others[0])
				? 'not-friends'
				: sameRoom
					? 'same-room'
					: undefined;
		return [
			last?.at ?? place.since,
			{
				id,
				kind: place.kind,
				name: place.name,
				people,
				members: place.members.length - waiting.length,
				...(waiting.length ? { waiting } : {}),
				...(place.joined ? {} : { notJoined: true as const }),
				...(place.askedBy ? { askedBy: await person(env, place.askedBy) } : {}),
				...(last
					? {
							last: withoutBlocked([last], hidden)[0],
							lastFrom: await person(env, last.from),
							lastIn: channelId(id, summary.lastIn)
						}
					: {}),
				unread: channels.reduce((sum, channel) => sum + channel.unread, 0),
				...(place.kind === 'group' && (place.joined || place.owner)
					? {
							channels: channels.map(({ id: number, name, unread, muted }) => ({
								id: channelId(id, number),
								name,
								unread,
								...(muted ? { muted: true as const } : {})
							}))
						}
					: {}),
				...(summary && channels.length > 1 && !summary.knowsChannels
					? { tellOfChannels: true as const }
					: {}),
				...(summary?.notify ? { notify: true as const } : {}),
				...(closed ? { closed } : {}),
				...(place.owner ? { owner: true as const } : {})
			}
		];
	};
	const found = await Promise.all([...ids, ...groups.map(groupChatId)].map(describe));
	return {
		chats: found
			.filter((chat) => chat !== undefined)
			.sort(([a], [b]) => b - a)
			.map(([, chat]) => chat)
	};
}

/** The ids in a request: other accounts, each once. */
function idsIn(value: unknown, me: string): string[] {
	if (!Array.isArray(value)) return [];
	return [...new Set(value.filter((id): id is string => typeof id === 'string'))].filter(
		(id) => id !== me
	);
}

/** Whether every one of `ids` is a friend of `me` and neither blocks the other. */
async function allFriends(env: MessagesEnv, me: string, ids: string[]): Promise<boolean> {
	const book = friendBook(env, me);
	const each = await Promise.all(
		ids.map(async (id) => (await book.relationTo(id)).friend && !(await eitherBlocks(env, me, id)))
	);
	return each.every(Boolean);
}

async function start(
	env: MessagesEnv,
	me: string,
	body: Record<string, unknown>
): Promise<MessagesAnswer> {
	const ids = idsIn(body.ids, me);
	if (!ids.length || ids.length >= MAX_CHAT_PEOPLE) return NOT_FOUND;
	if (!(await allFriends(env, me, ids))) return NOT_FOUND;
	const now = Date.now();
	const book = friendBook(env, me);
	const pair = ids.length === 1;
	if (!pair && (await book.chats()).length >= MAX_CHATS) {
		return { ok: false, status: 409, error: 'You are in too many chats. Leave one first.' };
	}
	const id = pair ? await pairChatId(me, ids[0]) : `s-${crypto.randomUUID()}`;
	const since = pair ? 0 : now;
	await chatRoom(env, id).start(
		pair ? 'pair' : 'several',
		pair ? '' : normaliseChatName(body.name),
		[
			{ id: me, state: 'in', by: null, since },
			...ids.map((other): ChatMember => ({
				id: other,
				state: pair ? 'in' : 'asked',
				by: me,
				since
			}))
		]
	);
	await book.noteChat(id, true, now);
	// A chat with one friend is in their list once something is written in it (send).
	if (!pair) await noteFor(env, ids, id, now);
	return {
		ok: true,
		body: { chat: id, ...(await listChats(env, me)) } satisfies StartedChat,
		...(pair ? {} : { tell: { to: [me, ...ids], event: { type: 'list' } } })
	};
}

async function noteFor(env: MessagesEnv, ids: string[], chat: string, now: number): Promise<void> {
	await Promise.all(ids.map((id) => friendBook(env, id).noteChat(chat, true, now)));
}

/** Who an open app must be told about a line sent at `at`, `me`'s other devices included. */
async function readersOf(
	place: Pick<Place, 'kind' | 'chat' | 'members'>,
	at: number
): Promise<string[]> {
	const inside = place.members.filter((m) => m.state === 'in' && m.since <= at).map((m) => m.id);
	if (place.kind !== 'group') return inside;
	const recent = new Set(await place.chat.readers(Date.now() - RECENT_READER_MS));
	return inside.filter((id) => recent.has(id));
}

/** A line's id in a request, as the chat counts them. */
function lineIn(value: unknown): number | undefined {
	return typeof value === 'string' && /^[1-9]\d{0,14}$/.test(value) ? Number(value) : undefined;
}

/** Runs one action for `me`, an account already signed in. */
export async function runMessages(
	env: MessagesEnv,
	me: string,
	action: MessageAction,
	body: Record<string, unknown>
): Promise<MessagesAnswer> {
	if (action === 'start') return start(env, me, body);
	const id = body.chat;
	const place = typeof id === 'string' && id.length <= 80 ? await placeOf(env, me, id) : undefined;
	if (!place) return NOT_FOUND;
	if (action === 'answer' || action === 'leave') {
		return comeOrGo(env, me, place, action === 'answer' && body.join === true);
	}
	const { chat } = place;
	const now = Date.now();
	if (action === 'switch') {
		if (!place.owner || typeof body.off !== 'boolean') return NOT_FOUND;
		await chat.start('group', '', []);
		await chat.switchOff(body.off);
		return {
			ok: true,
			body: await listChats(env, me),
			tell: { to: [me, ...(await readersOf(place, now))], event: { type: 'list' } }
		};
	}
	if (action === 'add-channel' || action === 'rename-channel' || action === 'delete-channel') {
		return changeChannels(env, me, place, action, body.name);
	}
	// Nobody sees or does anything in a chat until they say yes to it.
	if (!place.joined) return NOT_FOUND;
	switch (action) {
		case 'open': {
			const before = lineIn(body.before);
			const [hidden, page, pinned] = await Promise.all([
				blockedBy(env, me),
				chat.lines(place.channel, place.since, before),
				before === undefined ? chat.pins(place.channel, place.since) : []
			]);
			if (before === undefined) await chat.read(me, place.channel, now);
			const lines = withoutBlocked(page.lines, hidden);
			const pins = withoutBlocked(pinned, hidden);
			const people = await peopleOf(
				env,
				[...lines, ...pins].flatMap((line) => [
					line.from,
					...Object.values(line.reactions ?? {}).flat()
				])
			);
			return { ok: true, body: { lines, people, more: page.more, pins } satisfies OpenedChat };
		}
		case 'open-card': {
			const line = lineIn(body.line);
			const card =
				line === undefined ? undefined : await chat.card(place.channel, line, place.since);
			if (!card) return NOT_FOUND;
			const { kind, target, at } = card;
			const over = kind === 'invite' && inviteOver(at, now);
			return { ok: true, body: (over ? { closed: true } : { kind, target }) satisfies OpenedCard };
		}
		case 'read': {
			if (typeof body.at !== 'number' || !Number.isFinite(body.at)) return NOT_FOUND;
			await chat.read(me, place.channel, Math.min(body.at, now));
			return { ok: true, body: { ok: true } };
		}
		case 'mute': {
			if (place.kind !== 'group' || typeof body.on !== 'boolean') return NOT_FOUND;
			await chat.mute(me, place.channel, body.on);
			return { ok: true, body: await listChats(env, me) };
		}
		case 'notify': {
			if (typeof body.on !== 'boolean') return NOT_FOUND;
			await chat.notify(me, body.on);
			return { ok: true, body: await listChats(env, me) };
		}
		case 'know-channels':
			await chat.knowChannels(me);
			return { ok: true, body: await listChats(env, me) };
		case 'add':
			return add(env, me, place, body, now);
		case 'block': {
			const line = lineIn(body.line);
			const writer =
				line === undefined ? undefined : (await chat.wrote(place.channel, line, place.since))?.from;
			if (!writer || writer === me) return NOT_FOUND;
			await blockAccount(env, me, writer);
			return { ok: true, body: await listChats(env, me) };
		}
		case 'delete': {
			const line = lineIn(body.line);
			if (line === undefined || !(await chat.deleteLine(me, place.channel, line, place.owner))) {
				return NOT_FOUND;
			}
			return {
				ok: true,
				body: { ok: true },
				tell: {
					to: await readersOf(place, now),
					event: { type: 'deleted', chat: place.thread, line: String(line) }
				}
			};
		}
	}
	if (await closedFor(env, me, place)) return CLOSED;
	const line = await changeLine(env, me, place, action, body, now);
	if (line === 'slow') {
		return { ok: false, status: 429, error: 'Too many messages. Wait a moment.' };
	}
	if (line === 'full') {
		return { ok: false, status: 409, error: 'Too many pinned messages. Unpin one first.' };
	}
	if (!line) return NOT_FOUND;
	// A pin says who wrote the line, for an app that hasn't loaded it; not who pinned it.
	const by = await person(env, action === 'pin' ? line.from : me);
	const named = place.channels.length > 1 && place.channels.find((c) => c.id === place.channel);
	return {
		ok: true,
		body: { line } satisfies SentLine,
		tell: {
			to: await readersOf(place, line.at),
			event: { type: 'line', chat: place.thread, line, by }
		},
		...(action === 'send' && {
			push: {
				from: me,
				message: {
					type: 'account-message',
					from: by.username,
					name: place.name,
					...(named && named.name && { channel: named.name }),
					chat: place.thread
				}
			}
		})
	};
}

/**
 * The devices a new line is pushed to: of those who turned that on for the chat, the ones with
 * no app open (`open` were told there) who don't block who wrote it. They count as told.
 */
export async function pushDevices(
	env: MessagesEnv,
	{ from, message }: NewLine,
	open: string[]
): Promise<AccountDevices[]> {
	const { chat: id, channel } = chatAndChannel(message.chat);
	const chat = chatRoom(env, id);
	const now = Date.now();
	const skip = new Set([from, ...open]);
	const asked = (await chat.toNotify(channel, now)).filter((other) => !skip.has(other));
	const found = await Promise.all(
		asked.map(async (other): Promise<AccountDevices> => {
			const book = friendBook(env, other);
			const blocks = (await book.relationTo(from)).blocked;
			return [other, blocks ? [] : await book.invitePushTargets(now, 'messages')];
		})
	);
	const told = found.filter(([, devices]) => devices.length);
	if (told.length) {
		await chat.notified(
			channel,
			told.map(([other]) => other),
			now
		);
	}
	return told;
}

/** Devices the push service says are gone are forgotten. */
export async function dropPushDevices(
	env: MessagesEnv,
	gone: [account: string, endpoints: string[]][]
): Promise<void> {
	await Promise.all(
		gone.map(([account, endpoints]) =>
			friendBook(env, account).dropPushDevices(endpoints, 'messages')
		)
	);
}

/** A new line, an edit, a reaction or a pin, in a chat `me` may write in. */
async function changeLine(
	env: MessagesEnv,
	me: string,
	place: Place,
	action: 'send' | 'edit' | 'react' | 'pin',
	body: Record<string, unknown>,
	now: number
): Promise<ChatLine | 'slow' | 'full' | undefined> {
	const { chat, channel } = place;
	const line = lineIn(body.line);
	if (action === 'react') {
		const emoji = cleanReaction(body.emoji);
		if (!emoji || line === undefined || typeof body.on !== 'boolean') return undefined;
		return chat.react(me, channel, line, emoji, body.on, place.since);
	}
	if (action === 'pin') {
		if (line === undefined || typeof body.on !== 'boolean') return undefined;
		return chat.pin(channel, line, body.on, place.since, MAX_PINS);
	}
	const card = action === 'send' && body.card !== undefined ? readCard(body.card) : undefined;
	if (action === 'send' && body.card !== undefined && !card) return undefined;
	const text = card?.title ?? cleanChatText(body.text);
	if (!text) return undefined;
	if (action === 'edit')
		return line === undefined ? undefined : chat.edit(me, channel, line, text, now);
	if (place.kind === 'pair') await noteFor(env, othersIn(place, me), place.id, now);
	return (await chat.send(me, channel, text, lineIn(body.replyTo), now, card)) ?? 'slow';
}

/** A group's owner adds, renames or deletes a channel, in its chat or before joining it. */
async function changeChannels(
	env: MessagesEnv,
	me: string,
	place: Place,
	action: 'add-channel' | 'rename-channel' | 'delete-channel',
	named: unknown
): Promise<MessagesAnswer> {
	const { chat, channel, channels } = place;
	if (!place.owner) return NOT_FOUND;
	// Nobody may have joined the chat yet.
	await chat.start('group', '', []);
	if (action === 'delete-channel') {
		if (!channel) return NOT_FOUND;
		await chat.deleteChannel(channel);
	} else {
		const name = normaliseChatName(named).slice(0, MAX_CHANNEL_NAME).trim();
		if (!name) return NOT_FOUND;
		const adding = action === 'add-channel';
		const same = (other: Channel) => other.name.toLowerCase() === name.toLowerCase();
		if (channels.some((other) => same(other) && (adding || other.id !== channel))) {
			return { ok: false, status: 409, error: 'There is a channel with this name.' };
		}
		if (!adding) await chat.nameChannel(channel, name);
		else if ((await chat.addChannel(name, MAX_CHANNELS)) === undefined) {
			return { ok: false, status: 409, error: 'This chat has as many channels as it can.' };
		}
	}
	return {
		ok: true,
		body: await listChats(env, me),
		tell: { to: [me, ...(await readersOf(place, Date.now()))], event: { type: 'list' } }
	};
}

/** Asks more of `me`'s friends into a chat with several people. */
async function add(
	env: MessagesEnv,
	me: string,
	place: Place,
	body: Record<string, unknown>,
	now: number
): Promise<MessagesAnswer> {
	const here = new Set(place.members.map((member) => member.id));
	const ids = idsIn(body.ids, me).filter((id) => !here.has(id));
	if (place.kind !== 'several' || !ids.length) return NOT_FOUND;
	if (here.size + ids.length > MAX_CHAT_PEOPLE) {
		return { ok: false, status: 409, error: 'This chat is full.' };
	}
	if (!(await allFriends(env, me, ids))) return NOT_FOUND;
	await place.chat.ask(ids.map((id) => ({ id, state: 'asked', by: me, since: now })));
	await noteFor(env, ids, place.id, now);
	return {
		ok: true,
		body: await listChats(env, me),
		tell: { to: [...here, ...ids], event: { type: 'list' } }
	};
}

/** Joins a chat `me` was asked into, or their group's, or leaves it: saying no is leaving. */
async function comeOrGo(
	env: MessagesEnv,
	me: string,
	place: Place,
	join: boolean
): Promise<MessagesAnswer> {
	if (place.kind === 'pair') return NOT_FOUND;
	const book = friendBook(env, me);
	const now = Date.now();
	if (place.kind === 'group') {
		if (join) {
			await place.chat.start('group', '', []);
			await place.chat.ask([{ id: me, state: 'in', by: null, since: now }]);
			// The question they said yes to says that it covers every channel.
			await place.chat.knowChannels(me);
			// Not listed: the list has every group. Noted, so that deleting the account reaches it.
			await book.noteChat(place.id, false, now);
		} else await place.chat.leave(me);
	} else if (join) {
		if ((await book.chats()).length > MAX_CHATS) {
			return { ok: false, status: 409, error: 'You are in too many chats. Leave one first.' };
		}
		await place.chat.join(me);
	} else {
		await place.chat.leave(me);
		// Kept, not listed, so that deleting the account still reaches what they wrote.
		await book.noteChat(place.id, false, now);
		await endIfEmpty(
			env,
			place.id,
			place.members.filter((m) => m.id !== me)
		);
	}
	return {
		ok: true,
		body: await listChats(env, me),
		tell: { to: [me, ...othersIn(place, me)], event: { type: 'list' } }
	};
}

/** A chat nobody is in goes, with what was asked of anyone. */
async function endIfEmpty(env: MessagesEnv, id: string, left: ChatMember[]): Promise<void> {
	if (left.some((member) => member.state === 'in')) return;
	await chatRoom(env, id).erase();
	await Promise.all(left.map((member) => friendBook(env, member.id).dropChat(id)));
}

/** An account is being deleted: everything it wrote goes, from every chat it was ever in. */
export async function forgetMessages(env: MessagesEnv, me: string): Promise<void> {
	const ids = await friendBook(env, me).chats(true);
	await Promise.all(
		ids.map(async (id) => {
			const left = await chatRoom(env, id).forget(me);
			if (groupOfChat(id)) return;
			// A chat with one friend goes with either of them.
			if (id.startsWith('p-')) {
				await chatRoom(env, id).erase();
				await Promise.all(left.map((member) => friendBook(env, member.id).dropChat(id)));
			} else await endIfEmpty(env, id, left);
		})
	);
}

/** The words of a line `me` can read, or a channel's name, for a report of it (worker/reports.ts). */
export async function messageSeenBy(
	env: MessagesEnv,
	me: string,
	chat: string,
	line: string
): Promise<string | undefined> {
	const place = await placeOf(env, me, chat);
	const id = lineIn(line);
	if (!place?.joined) return undefined;
	if (line === CHANNEL_NAME_LINE) {
		return place.channels.find((channel) => channel.id === place.channel)?.name || undefined;
	}
	return id === undefined
		? undefined
		: (await place.chat.wrote(place.channel, id, place.since))?.text;
}

/** Who wrote a line, for a report of it; undefined for a channel's name and a line that is gone. */
export async function messageAuthor(
	env: MessagesEnv,
	id: string,
	line: string
): Promise<string | undefined> {
	const { chat, channel } = chatAndChannel(id);
	const number = line === CHANNEL_NAME_LINE ? undefined : lineIn(line);
	return number === undefined
		? undefined
		: (await chatRoom(env, chat).wrote(channel, number, 0))?.from;
}

/**
 * An admin takes down one reported line, or a channel's name; nothing else in its chat is read.
 * Who to tell.
 */
export async function takeDownMessage(env: MessagesEnv, id: string, line: string): Promise<Tell> {
	const { chat: of, channel } = chatAndChannel(id);
	const chat = chatRoom(env, of);
	const [info, number] = [await chat.info(), lineIn(line)];
	const nobody: Tell = { to: [], event: { type: 'list' } };
	if (!info?.channels.some((each) => each.id === channel)) return nobody;
	const to = () => readersOf({ kind: info.kind, chat, members: info.members }, Date.now());
	if (line === CHANNEL_NAME_LINE) {
		await chat.nameChannel(channel, '');
		return { to: await to(), event: { type: 'list' } };
	}
	if (number === undefined || !(await chat.deleteLine('', channel, number, true))) return nobody;
	return {
		to: await to(),
		event: { type: 'deleted', chat: id, line }
	};
}

/** Someone left a group, or was removed: they are out of its chat too, and what they wrote stays. */
export async function leaveGroupChat(env: MessagesEnv, code: string, id: string): Promise<void> {
	await chatRoom(env, groupChatId(code)).leave(id);
}

/** A group was deleted: its chat goes too. */
export async function endGroupChat(env: MessagesEnv, code: string): Promise<void> {
	await chatRoom(env, groupChatId(code)).erase();
}

/**
 * For "Download my data": the chats `me` is in, and what they wrote and reacted in every chat.
 * What other people wrote is theirs, so it is left out.
 */
export async function exportMessages(env: MessagesEnv, me: string): Promise<object[]> {
	const [{ chats }, ids] = await Promise.all([listChats(env, me), friendBook(env, me).chats(true)]);
	const all = new Set([...ids, ...chats.map((chat) => chat.id)]);
	const found = await Promise.all(
		[...all].map(async (id) => {
			const chat = chats.find((each) => each.id === id);
			const sent = await chatRoom(env, id).sentBy(me);
			if (!chat && !sent.lines.length && !sent.reactions.length) return undefined;
			return {
				...(chat
					? { kind: chat.kind, name: chat.name, people: chat.people.map((p) => p.username) }
					: { left: true }),
				...(chat?.channels?.some((channel) => channel.muted)
					? {
							muted: chat.channels
								.filter((channel) => channel.muted)
								.map(({ name }) => name || 'general')
						}
					: {}),
				...(chat?.notify ? { notifies: true } : {}),
				messages: sent.lines.map(({ text, at, channel, history, card, target }) => ({
					text,
					at,
					...(channel && { channel }),
					...(card && { card, target }),
					...(history && { history })
				})),
				reactions: sent.reactions
			};
		})
	);
	return found.filter((chat) => chat !== undefined);
}
