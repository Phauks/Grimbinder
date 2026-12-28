/**
 * Where an account stands in each of its chats: whether it is in it, what it sees of it, who else
 * is there, and the list of them all. What it may do there is messages.ts and joining.ts.
 */
import {
	channelId,
	chatAndChannel,
	groupChatId,
	groupOfChat,
	type AccountChat,
	type ChatClosed,
	type ChatHeading,
	type ChatKind,
	type ChatPerson,
	type LiveEvent,
	type MessagesResponse
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { withoutBlocked } from '../../src/lib/core/protocol/messages/blocked.ts';
import { userStub, type AccountEnv } from '../account/objects.ts';
import type { FriendBook } from '../friends/book.ts';
import type { FriendGroup } from '../friends/group.ts';
import { friendGroup } from '../friends/groups.ts';
import { friendBook } from '../friends/routes.ts';
import { sightOf, type AccountChatRoom, type ChatMember } from './chat.ts';
import type { Channel } from './layout.ts';
import { WHOLE, type Sight } from './comings.ts';
import type { NewLine } from './push.ts';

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

/** `also`: more to tell, to others or of something else. */
export type MessagesAnswer =
	| { ok: true; body: unknown; tell?: Tell; also?: Tell[]; push?: NewLine }
	| { ok: false; status: number; error: string };

export const NOT_FOUND: MessagesAnswer = { ok: false, status: 404, error: 'Not found' };
/**
 * A group's new lines go at once to members who opened its chat in the last week; the others see
 * them when they next open the app. A group holds up to 500 people.
 */
const RECENT_READER_MS = 7 * 24 * 60 * 60 * 1000;

export function chatRoom(env: MessagesEnv, id: string): DurableObjectStub<AccountChatRoom> {
	return env.ACCOUNT_CHATS.get(env.ACCOUNT_CHATS.idFromName(id));
}

/** A chat as `me` stands in it. Undefined when it isn't theirs to see. */
export interface Place {
	id: string;
	/** The channel asked for, in a group's chat, or a thread's number below zero; else 0. */
	channel: number;
	/** For a thread: the channel its message is in. */
	on?: number;
	/** That channel's id, or the chat's own (channelId): what an open app knows its lines by. */
	thread: string;
	channels: Channel[];
	headings: ChatHeading[];
	chat: DurableObjectStub<AccountChatRoom>;
	kind: ChatKind;
	name: string;
	off: boolean;
	/** They started the group. */
	owner: boolean;
	/** They said yes to it. Until then they get nothing said in it. */
	joined: boolean;
	/** Who asked them in, until they answer. */
	askedBy?: string;
	/** While asked: the chat they share with who asked. */
	sharedChat?: string;
	/** What they see of it. */
	sight: Sight;
	/** When they joined or were asked: in a channel they never opened, lines since are unread. */
	came: number;
	/** Everyone in it or asked, `me` included; for a group, the members who joined its chat. */
	members: ChatMember[];
}

export async function placeOf(
	env: MessagesEnv,
	me: string,
	thread: string
): Promise<Place | undefined> {
	const { chat: id, channel } = chatAndChannel(thread);
	const chat = chatRoom(env, id);
	const code = groupOfChat(id);
	if (code !== undefined) {
		const group = friendGroup(env, code);
		const [info, ids, held] = await Promise.all([
			group.info(),
			group.members(),
			chat.info(channel)
		]);
		if (!info || !ids.includes(me)) return undefined;
		const channels = held?.channels ?? [{ id: 0, name: '' }];
		const on = held?.on;
		if (on === undefined && !channels.some((each) => each.id === channel)) return undefined;
		const mine = held?.members.find((member) => member.id === me);
		return {
			id,
			channel,
			thread,
			...(on === undefined ? {} : { on }),
			channels,
			headings: held?.headings ?? [],
			chat,
			kind: 'group',
			name: info.name,
			off: held?.off ?? false,
			owner: info.owner === me,
			joined: !!mine,
			sight: WHOLE,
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
		headings: info.headings,
		chat,
		kind: info.kind,
		name: info.name,
		off: info.off,
		owner: false,
		joined: mine.state === 'in',
		...(mine.state === 'asked' && mine.by ? { askedBy: mine.by } : {}),
		...(mine.state === 'asked' && mine.with?.shares ? { sharedChat: mine.with.shares } : {}),
		sight: sightOf(mine),
		came: mine.since,
		members: info.members
	};
}

/** Those to write in. */
export const textChannels = <C extends Channel>(channels: readonly C[]): C[] =>
	channels.filter((channel) => !channel.voice);

export const othersIn = (place: Place, me: string) =>
	place.members.filter((member) => member.id !== me).map((member) => member.id);

/**
 * Whether the other of the two has their account closed. The chat is in nobody's list then, and
 * comes back with them (core/protocol/account/closing.ts); deleted, it goes with them.
 */
export const isWaiting = (place: Place): boolean =>
	place.kind === 'pair' && place.members.length < 2;

/** Whether two accounts are in one room now; never says so of someone who hides being on. */
export async function inSameRoom(
	env: MessagesEnv,
	mine: string[],
	other: string
): Promise<boolean> {
	if (!mine.length) return false;
	const theirs = await friendBook(env, other).rooms(Date.now());
	return theirs.some((code) => mine.includes(code));
}

export async function person(env: MessagesEnv, id: string): Promise<ChatPerson> {
	const user = await userStub(env, id).profile();
	return { id, username: user?.username ?? null, icon: user?.icon ?? null };
}

/** People by id, each looked up once; the server's own lines are from nobody (''). */
export function peopleOf(env: MessagesEnv, ids: Iterable<string>): Promise<ChatPerson[]> {
	return Promise.all([...new Set(ids)].filter(Boolean).map((id) => person(env, id)));
}

export const blockedBy = async (env: MessagesEnv, me: string): Promise<Set<string>> =>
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
		if (isWaiting(place)) return undefined;
		if (place.kind === 'pair' && others.some((other) => hidden.has(other))) return undefined;
		if (place.askedBy !== undefined && hidden.has(place.askedBy)) return undefined;
		const [people, summary, sameRoom] = await Promise.all([
			place.kind === 'group' ? [] : peopleOf(env, others),
			place.joined ? place.chat.summary(me, [...hidden], place.sight, place.came) : undefined,
			place.kind === 'pair' && inSameRoom(env, rooms, others[0])
		]);
		const last = summary?.last;
		const channels =
			summary?.channels ??
			place.channels.map((channel) => ({ ...channel, unread: 0, muted: false }));
		const threads = summary?.threads ?? [];
		const waiting = place.members.filter((m) => m.state === 'asked').map((m) => m.id);
		const closed: ChatClosed | undefined = place.off
			? 'off'
			: place.kind === 'pair' && !friends.has(others[0])
				? 'not-friends'
				: sameRoom
					? 'same-room'
					: undefined;
		return [
			last?.at ?? place.came,
			{
				id,
				kind: place.kind,
				name: place.name,
				people,
				members: place.members.length - waiting.length,
				...(waiting.length ? { waiting } : {}),
				...(place.joined ? {} : { notJoined: true as const }),
				...(place.askedBy ? { askedBy: await person(env, place.askedBy) } : {}),
				...(place.askedBy && place.sight.from < place.sight.asked
					? { history: true as const }
					: {}),
				...(place.sharedChat ? { sharedChat: place.sharedChat } : {}),
				...(last
					? {
							last: withoutBlocked([last], hidden)[0],
							lastFrom: await person(env, last.from),
							lastIn: channelId(id, summary.lastIn)
						}
					: {}),
				unread: [...channels, ...threads].reduce((sum, { unread }) => sum + unread, 0),
				...(place.kind === 'group' && (place.joined || place.owner)
					? {
							channels: channels.map(({ id: number, name, unread, muted, heading, voice }) => ({
								id: channelId(id, number),
								name,
								unread,
								...(voice ? { voice } : {}),
								...(muted ? { muted: true as const } : {}),
								...(heading === undefined ? {} : { heading })
							})),
							...(threads.length
								? {
										threads: threads.map(({ root, on, name, unread, muted }) => ({
											id: channelId(id, -root),
											name,
											unread,
											...(muted ? { muted: true as const } : {}),
											on: channelId(id, on)
										}))
									}
								: {}),
							...(place.headings.length ? { headings: place.headings } : {})
						}
					: {}),
				...(summary && textChannels(channels).length > 1 && !summary.knowsChannels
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

/** Who an open app must be told about a line sent at `at`, `me`'s other devices included. */
export async function readersOf(
	place: Pick<Place, 'kind' | 'chat' | 'members'>,
	at: number
): Promise<string[]> {
	const inside = place.members.filter((m) => m.state === 'in' && m.since <= at).map((m) => m.id);
	if (place.kind !== 'group') return inside;
	const recent = new Set(await place.chat.readers(Date.now() - RECENT_READER_MS));
	return inside.filter((id) => recent.has(id));
}

/** Tells of the message a thread is on, once something is written or deleted there: its count changed. */
export async function tellRoot(
	env: MessagesEnv,
	chat: DurableObjectStub<AccountChatRoom>,
	id: string,
	channel: number,
	to: string[]
): Promise<Tell[]> {
	if (channel >= 0) return [];
	const root = await chat.root(channel);
	if (!root) return [];
	const { line, on } = root;
	const by = await person(env, line.from);
	return [{ to, event: { type: 'line', chat: channelId(id, on), line, by } }];
}

/** A line's id in a request, as the chat counts them. */
export function lineIn(value: unknown): number | undefined {
	return typeof value === 'string' && /^[1-9]\d{0,14}$/.test(value) ? Number(value) : undefined;
}
