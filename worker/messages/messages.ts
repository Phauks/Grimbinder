/**
 * What an account may do with its messages (messages-protocol.ts). It runs in the shared data
 * Worker, beside the chats, the friend books and the groups, so one request from the app is one
 * call over the service binding, however many chats an account has: a request may make at most
 * 32 of those (developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/).
 *
 * Who may write to whom:
 * - A chat with one other person: friends, and neither blocks the other. Blocking also takes the
 *   chat out of the blocker's list; the blocked one sees only that they aren't friends.
 * - A chat with several: each was asked in by a friend and said yes, and may leave. Someone they
 *   block is left out of what they see. Whoever adds a friend to it lets them see its earlier
 *   messages, as far back as they do themselves; whoever starts a new chat with the same people
 *   shows them nothing of this one. A chat of two never opens to anyone else.
 * - A group's chat: the members who said yes to it, friends or not, while its owner has it on.
 *   Being in the group doesn't put anyone in its chat, and leaving the chat isn't leaving the group.
 *   Its owner may sort them under headings, and add channels to it: the one yes covers all of them, also those added later, and
 *   everything a chat's end does (leaving, deleting, downloading) it does in every channel. Anyone
 *   in it may write in a thread on any message there, which is as open to everyone as its channel.
 */
import { cleanChatText, cleanReaction } from '../../src/lib/core/sync/room-chat.ts';
import type { ChatLine } from '../../src/lib/core/sync/chat-lines.ts';
import {
	inviteOver,
	readCard,
	type OpenedCard
} from '../../src/lib/core/protocol/messages/cards-protocol.ts';
import { readLayout } from '../../src/lib/core/protocol/messages/group-layout.ts';
import {
	channelId,
	chatAndChannel,
	groupOfChat,
	MAX_CHANNEL_NAME,
	MAX_CHANNELS,
	MAX_VOICE_CHANNELS,
	MAX_HEADINGS,
	MAX_PINS,
	normaliseChatName,
	type ChatClosed,
	type MessageAction,
	type OpenedChat,
	type SentLine
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { withoutBlocked } from '../../src/lib/core/protocol/messages/blocked.ts';
import { isSuspended } from '../account/objects.ts';
import { blockAccount, eitherBlocks, friendBook } from '../friends/routes.ts';
import type { Channel } from './layout.ts';
import { asSeen } from './comings.ts';
import { add, comeOrGo, endIfEmpty, name, noteFor, SLOW, start } from './joining.ts';
import {
	blockedBy,
	chatRoom,
	inSameRoom,
	isWaiting,
	lineIn,
	listChats,
	NOT_FOUND,
	othersIn,
	peopleOf,
	person,
	placeOf,
	readersOf,
	textChannels,
	type MessagesAnswer,
	type MessagesEnv,
	tellRoot,
	type Place
} from './places.ts';

/** What a suspended account can't do; it can still read, leave, block and delete. */
const WRITES: readonly MessageAction[] = [
	'start',
	'send',
	'edit',
	'react',
	'add',
	'name',
	'add-channel',
	'rename-channel',
	'add-heading',
	'rename-heading'
];
const SUSPENDED: MessagesAnswer = {
	ok: false,
	status: 403,
	error: 'Your account is suspended, so you can’t send messages.'
};
const CLOSED: MessagesAnswer = { ok: false, status: 409, error: 'This chat is closed.' };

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

/** Runs one action for `me`, an account already signed in. */
export async function runMessages(
	env: MessagesEnv,
	me: string,
	action: MessageAction,
	body: Record<string, unknown>
): Promise<MessagesAnswer> {
	if (WRITES.includes(action) && (await isSuspended(env, me))) return SUSPENDED;
	if (action === 'start') return start(env, me, body);
	const id = body.chat;
	const place = typeof id === 'string' && id.length <= 80 ? await placeOf(env, me, id) : undefined;
	if (!place || isWaiting(place)) return NOT_FOUND;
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
		return changeChannels(env, me, place, action, body);
	}
	if (
		action === 'add-heading' ||
		action === 'rename-heading' ||
		action === 'delete-heading' ||
		action === 'arrange'
	) {
		return changeHeadings(env, me, place, action, body);
	}
	// Nobody sees or does anything in a chat until they say yes to it. Nothing is written in a
	// voice channel.
	if (!place.joined || place.channels.find((c) => c.id === place.channel)?.voice) return NOT_FOUND;
	switch (action) {
		case 'open': {
			const before = lineIn(body.before);
			const [hidden, page, pinned, on] = await Promise.all([
				blockedBy(env, me),
				chat.lines(place.channel, place.sight, before),
				before === undefined ? chat.pins(place.channel, place.sight) : [],
				before === undefined ? chat.root(place.channel) : undefined
			]);
			if (before === undefined) await chat.read(me, place.channel, now);
			const lines = withoutBlocked(page.lines, hidden);
			const pins = withoutBlocked(pinned, hidden);
			const [root] = on ? withoutBlocked([on.line], hidden) : [];
			const people = await peopleOf(
				env,
				[...lines, ...pins, ...(root ? [root] : [])].flatMap((line) => [
					line.from,
					...(line.event?.who ?? []),
					...Object.values(line.reactions ?? {}).flat()
				])
			);
			return {
				ok: true,
				body: {
					lines,
					people,
					more: page.more,
					pins,
					...(root && on ? { root, on: channelId(place.id, on.on) } : {})
				} satisfies OpenedChat
			};
		}
		case 'open-card': {
			const line = lineIn(body.line);
			const card =
				line === undefined ? undefined : await chat.card(place.channel, line, place.sight);
			if (!card) return NOT_FOUND;
			const { kind, target, at } = card;
			// An invite isn't for someone who was only asked into the chat after it.
			const over = kind === 'invite' && (inviteOver(at, now) || at < place.sight.asked);
			return { ok: true, body: (over ? { closed: true } : { kind, target }) satisfies OpenedCard };
		}
		case 'read': {
			if (typeof body.at !== 'number' || !Number.isFinite(body.at)) return NOT_FOUND;
			await chat.read(me, place.channel, Math.min(body.at, now));
			return { ok: true, body: { ok: true } };
		}
		case 'mute': {
			// A thread is muted with the channel its message is in.
			if (place.kind !== 'group' || place.on !== undefined || typeof body.on !== 'boolean')
				return NOT_FOUND;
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
		case 'name':
			return name(env, me, place, body.name);
		case 'block': {
			const line = lineIn(body.line);
			const writer =
				line === undefined ? undefined : (await chat.wrote(place.channel, line, place.sight))?.from;
			if (!writer || writer === me) return NOT_FOUND;
			await blockAccount(env, me, writer);
			return { ok: true, body: await listChats(env, me) };
		}
		case 'delete': {
			const line = lineIn(body.line);
			if (line === undefined || !(await chat.deleteLine(me, place.channel, line, place.owner))) {
				return NOT_FOUND;
			}
			const to = await readersOf(place, now);
			return {
				ok: true,
				body: { ok: true },
				tell: { to, event: { type: 'deleted', chat: place.thread, line: String(line) } },
				also: await tellRoot(env, chat, place.id, place.channel, to)
			};
		}
	}
	if (await closedFor(env, me, place)) return CLOSED;
	if (action === 'typing') {
		const stop = body.stop === true;
		// Nobody waits for words that a suspended account can't send.
		if ((await isSuspended(env, me)) || !(await chat.typing(me, now, stop)))
			return { ok: true, body: { ok: true } };
		const others = (await readersOf(place, now)).filter((other) => other !== me);
		return {
			ok: true,
			body: { ok: true },
			tell: {
				to: others,
				event: {
					type: 'typing',
					chat: place.thread,
					by: await person(env, me),
					...(stop && { stop })
				}
			}
		};
	}
	const line = await changeLine(env, me, place, action, body, now);
	if (line === 'slow') return SLOW;
	if (line === 'full') {
		return { ok: false, status: 409, error: 'Too many pinned messages. Unpin one first.' };
	}
	if (!line) return NOT_FOUND;
	// A pin says who wrote the line, for an app that hasn't loaded it; not who pinned it.
	const by = await person(env, action === 'pin' ? line.from : me);
	const named =
		textChannels(place.channels).length > 1 &&
		place.channels.find((c) => c.id === (place.on ?? place.channel));
	const to = await readersOf(place, line.at);
	return {
		ok: true,
		body: { line: asSeen(line, place.sight) } satisfies SentLine,
		tell: { to, event: { type: 'line', chat: place.thread, line, by } },
		...(action === 'send' && {
			also: await tellRoot(env, chat, place.id, place.channel, to),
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
		return chat.react(me, channel, line, emoji, body.on, place.sight);
	}
	if (action === 'pin') {
		if (line === undefined || typeof body.on !== 'boolean') return undefined;
		return chat.pin(channel, line, body.on, place.sight, MAX_PINS);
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
	body: Record<string, unknown>
): Promise<MessagesAnswer> {
	const { chat, channel, channels } = place;
	if (!place.owner || place.on !== undefined) return NOT_FOUND;
	// Nobody may have joined the chat yet.
	await chat.start('group', '', []);
	if (action === 'delete-channel') {
		if (!channel) return NOT_FOUND;
		await chat.deleteChannel(channel);
	} else {
		const name = normaliseChatName(body.name).slice(0, MAX_CHANNEL_NAME).trim();
		if (!name) return NOT_FOUND;
		const adding = action === 'add-channel';
		const voice = body.voice === true;
		const same = (other: Channel) => other.name.toLowerCase() === name.toLowerCase();
		if (channels.some((other) => same(other) && (adding || other.id !== channel))) {
			return { ok: false, status: 409, error: 'There’s already a channel with this name.' };
		}
		if (!adding) await chat.nameChannel(channel, name);
		else if (
			(await chat.addChannel(name, voice ? MAX_VOICE_CHANNELS : MAX_CHANNELS, voice)) === undefined
		) {
			return { ok: false, status: 409, error: 'This chat can’t have any more channels.' };
		}
	}
	return listChanged(env, me, place);
}

/** The new list, which everyone in the chat asks for too. */
async function listChanged(env: MessagesEnv, me: string, place: Place): Promise<MessagesAnswer> {
	return {
		ok: true,
		body: await listChats(env, me),
		tell: { to: [me, ...(await readersOf(place, Date.now()))], event: { type: 'list' } }
	};
}

/** A group's owner adds, renames or deletes a heading, or puts channels and headings in order. */
async function changeHeadings(
	env: MessagesEnv,
	me: string,
	place: Place,
	action: 'add-heading' | 'rename-heading' | 'delete-heading' | 'arrange',
	body: Record<string, unknown>
): Promise<MessagesAnswer> {
	const { chat, headings } = place;
	if (!place.owner) return NOT_FOUND;
	await chat.start('group', '', []);
	if (action === 'arrange') {
		const layout = readLayout(
			body.layout,
			place.channels.map(({ id }) => channelId(place.id, id)),
			headings.map(({ id }) => id)
		);
		if (!layout) return NOT_FOUND;
		await chat.arrange(
			layout.map(({ heading, channels }) => ({
				heading,
				channels: channels.map((id) => chatAndChannel(id).channel)
			}))
		);
		return listChanged(env, me, place);
	}
	const heading = headings.find(({ id }) => id === body.heading);
	if (action !== 'add-heading' && !heading) return NOT_FOUND;
	if (action === 'delete-heading') {
		await chat.deleteHeading(heading!.id);
		return listChanged(env, me, place);
	}
	const name = normaliseChatName(body.name).slice(0, MAX_CHANNEL_NAME).trim();
	if (!name) return NOT_FOUND;
	const same = headings.find((other) => other.name.toLowerCase() === name.toLowerCase());
	if (same && same !== heading) {
		return { ok: false, status: 409, error: 'There’s already a heading with this name.' };
	}
	if (heading && action === 'rename-heading') await chat.nameHeading(heading.id, name);
	else if (!(await chat.addHeading(name, MAX_HEADINGS))) {
		return { ok: false, status: 409, error: 'This group can’t have any more headings.' };
	}
	return listChanged(env, me, place);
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

/** An admin closed the account: what it wrote is out of every chat, until `on` brings it back. */
export async function showMessages(env: MessagesEnv, me: string, on: boolean): Promise<void> {
	const ids = await friendBook(env, me).chats(true);
	await Promise.all(ids.map((id) => chatRoom(env, id).show(me, on)));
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
			if (!chat && !sent.lines.length && !sent.reactions.length && !sent.events.length) {
				return undefined;
			}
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
				reactions: sent.reactions,
				...(sent.events.length ? { events: sent.events } : {})
			};
		})
	);
	return found.filter((chat) => chat !== undefined);
}
