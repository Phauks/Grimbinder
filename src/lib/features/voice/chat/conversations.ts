/**
 * The chats a device shows (Trevor, 2026-12-17: "chats are separate, not one long chain"; he
 * picked a list of chats, then one chat): the chat of wherever this device is (Town, a room or
 * the Storyteller's call), the spectators' chat, and one private chat per person this device may
 * message or has messages with. Built from what the call holds; nothing is stored.
 */
import type { JoinRules } from '#lib/core/join-rules/join-rules.ts';
import { coverBlocked, privatePartner, type ChatLine } from '#lib/core/sync/chat-lines.ts';
import { PRIVATE } from '#lib/core/sync/room-chat.ts';
import type { PlayerName } from '#lib/core/data/index.ts';
import type { FollowSeen } from '#lib/core/sync/room.ts';
import { isStoryteller, STORYTELLER, TOWN, type VoiceView } from '#lib/core/sync/room-voice.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { RowPerson } from '#lib/core/protocol/friends/friends-protocol.ts';
import { watchedTalk } from '../talks/talk-now.ts';
import type { VoiceCall } from '../voice-call.svelte.ts';

/** The room chat's id in the list. */
export const ROOM_CHAT = 'room';
/** The waiting room's chat's id in the list (core/sync/room-waiting.ts). */
export const WAITING_CHAT = 'waiting';
/** The spectators' chat's id in the list. */
export const SPECTATOR_CHAT = 'spectators';

/** The room's rules of conduct in the list, under every chat: read, never written in. */
export const CONDUCT = 'conduct';

/** The rules this device goes by in the room: a player's as they accepted them, or the host's own. */
export interface RoomConduct {
	rules: JoinRules;
	/** When this device accepted them, in ms since the epoch; none on the host's. */
	acceptedAt?: number;
}

export type ConversationKind = 'room' | 'spectators' | 'private';

export interface Conversation {
	/** `room`, `spectators`, or the other person's speaker id. */
	id: string;
	kind: ConversationKind;
	title: string;
	/** Who reads it, in a few words. */
	subtitle: string;
	lines: readonly ChatLine[];
	/** Its pinned lines, where `lines` holds only the newest (account chats); else those in `lines`. */
	pins?: readonly ChatLine[];
	/** This device may write in it now. */
	canSend: boolean;
	/** Lines from others since this device last read it. */
	unread: number;
	/** Who can be mentioned in it (@), by speaker id, never this device. */
	people: readonly string[];
	/** The other person, for a private chat's face. */
	with?: string;
	/** The colour they picked for their name, for a private chat's title. */
	colour?: string;
	/** Account chats (features/messages): the people in it, for its face. */
	profiles?: readonly (RowPerson | null)[];
	/** The call it is in, where that isn't the one this device talks in (`ChatSource.beside`). */
	call?: VoiceCall;
	/** Why this device can't write in it, in place of "Chat is closed now". */
	closed?: string;
	/** Read as this speaker's, whom this device follows: their lines on the right, nothing to change. */
	readAs?: string;
}

/**
 * What one open chat needs from where its lines are: a game's call (VoiceCall), or the
 * account's messages (features/messages/messages.svelte.ts). A send that answers `false`
 * didn't go, and its words come back to the field.
 */
export type ChatHost = Pick<
	VoiceCall,
	| 'you'
	| 'names'
	| 'pictures'
	| 'code'
	| 'desk'
	| 'changeRefused'
	| 'chatRefused'
	| 'spectatorChatRefused'
	| 'privateRefused'
	| 'markRead'
	| 'react'
	| 'edit'
	| 'pinLine'
	| 'sayToSpectators'
	| 'typists'
> &
	/**
	 * Blocking someone in a game's chat (room-blocks.svelte.ts), the colours people picked for
	 * their names, and deleting your own line in a slow game's; an account's chat has its own
	 * blocking and deleting, and no colours.
	 */
	Partial<Pick<VoiceCall, 'blocks' | 'colours' | 'keepsChat' | 'remove'>> & {
		say(text: string, replyTo?: string): boolean | Promise<boolean>;
		message(
			to: string,
			text: string,
			replyTo?: string,
			consult?: boolean
		): boolean | Promise<boolean>;
	};

/** When a line was sent: its time today, and the day too for one from before (account chats). */
export function chatTime(at: number, now = Date.now()): string {
	const today = new Date(now).toDateString() === new Date(at).toDateString();
	return intl.date(at, {
		...(today ? {} : { day: 'numeric', month: 'short' }),
		hour: 'numeric',
		minute: '2-digit'
	});
}

/** The player this device follows (core/sync/room-follow.ts), whose chats show in place of its own. */
export interface FollowedSpeaker {
	/** Their speaker id. */
	id: string;
	name: PlayerName;
	/** Since when, by the room's clock. */
	since: number;
	/** They let this device read their private messages. */
	reads: boolean;
}

/** What the chat list is built from: the call's own state. */
export interface ChatSource {
	you?: string;
	view?: VoiceView;
	names: Readonly<Record<string, string>>;
	/** The colour each picked for their name, when they picked one. */
	colours?: Readonly<Record<string, string>>;
	/** The room has no Storyteller of its own: a party game's, or the Room before any game. */
	noStoryteller?: boolean;
	/** It is the waiting room's call. */
	waitingRoom?: boolean;
	/** The Storyteller's other call, the waiting room's or the room's, whose chats show too. */
	beside?: VoiceCall;
	chat: readonly ChatLine[];
	canChat: boolean;
	spectatorChat: readonly ChatLine[];
	canSpectatorChat: boolean;
	privateChats: Readonly<Record<string, readonly ChatLine[]>>;
	privateTo: readonly string[];
	/** The people this device's person blocked, by speaker id: what they wrote is covered. */
	blocked?: ReadonlySet<string>;
	/** A slow game's room keeps Town's chat and the private ones (core/sync/slow-chat.ts). */
	keepsChat?: boolean;
	/** Whose chats these are, for a follower, and the lines that player got since. */
	follows?: FollowedSpeaker;
	followedLines?: readonly ChatLine[];
	/** Who followed whom this game: what is written to a followed player is read by more. */
	followLog?: readonly FollowSeen[];
}

/** When this device last read each chat, by chat id, in ms since the epoch. */
export type ReadMarks = Readonly<Record<string, number>>;

/** A speaker's name as chat shows it. */
export function speakerName(source: Pick<ChatSource, 'names'>, id: string): string {
	if (id === STORYTELLER) return t('voice.call.storyteller');
	return source.names[id] || t('voice.chat.someone');
}

function unreadIn(lines: readonly ChatLine[], you: string | undefined, since = 0): number {
	// A reported picture counts until it is judged, with the room's reports, not here.
	return lines.filter(
		(line) => line.from !== you && line.at > since && !line.report && !line.covered
	).length;
}

/** Whether this device's room chat is the Storyteller's call, not a place. */
function inCall(source: ChatSource): boolean {
	const view = source.view;
	return !!view?.called || (isStoryteller(source.you) && (view?.call?.length ?? 0) > 0);
}

/** The room chat's title and who reads it, from where this device's words go. */
function roomTitle(source: ChatSource): { title: string; subtitle: string } {
	if (source.waitingRoom)
		return { title: t('room.waiting.title'), subtitle: t('room.waiting.chatWho') };
	if (inCall(source)) return { title: t('voice.chat.call'), subtitle: t('voice.chat.callWho') };
	const here = source.view?.here ?? TOWN;
	const talks = source.view?.talks;
	if (here === talks?.mine?.id || here === talks?.watching)
		return { title: t('voice.talk.title'), subtitle: t('voice.talk.only') };
	const room = source.view?.rooms.find((r) => r.id === here);
	if (room) {
		const along = !!source.view?.along?.[room.id];
		return { title: room.name, subtitle: t(along ? 'voice.talk.only' : 'voice.chat.roomWho') };
	}
	return source.noStoryteller
		? { title: t('voice.chat.room'), subtitle: t('voice.chat.roomWho') }
		: {
				title: t('voice.call.town'),
				subtitle: t(source.keepsChat ? 'voice.chat.townKept' : 'voice.chat.townWho')
			};
}

/** Who is where this device's room chat goes, as far as this device can tell. */
function roomPeople(source: ChatSource): string[] {
	const view = source.view;
	if (inCall(source)) return [STORYTELLER, ...(view?.call ?? [])];
	const here = view?.here ?? TOWN;
	const talk = view?.talks?.mine;
	if (talk && here === talk.id) return [...talk.people];
	const watched = watchedTalk(view);
	if (watched) return [...watched.people];
	if (here !== TOWN) return [...(view?.people[here] ?? [])];
	const away = new Set(Object.values(view?.people ?? {}).flat());
	const everyone = source.noStoryteller
		? Object.keys(source.names)
		: [STORYTELLER, ...Object.keys(source.names)];
	return everyone.filter((id) => !away.has(id));
}

/** Whether the game has typed chat at any time. */
function hasRoomChat(view: VoiceView | undefined): boolean {
	const rules = view?.communication;
	return !rules || rules.day.chat !== 'off' || rules.night.chat !== 'off';
}

/** `ids` and everyone who wrote in `lines`, once each, never `you`. */
function peopleOf(ids: readonly string[], lines: readonly ChatLine[], you?: string): string[] {
	return [...new Set([...ids, ...lines.map((line) => line.from)])].filter((id) => id !== you);
}

const roomChatId = (source: ChatSource): string => (source.waitingRoom ? WAITING_CHAT : ROOM_CHAT);

/**
 * Every chat this device has, in the list's order: the room chat, the spectators' chat, the
 * Storyteller, then players by name. The Storyteller's other call's come in the same order: its
 * room chat second, then its private ones last.
 */
export function conversationsOf(source: ChatSource, read: ReadMarks = {}): Conversation[] {
	const list = ownConversations(source, read);
	const { beside } = source;
	if (!beside) return list;
	const others = ownConversations(beside, beside.chatRead).map((chat) => ({
		...chat,
		call: beside
	}));
	const first = list.filter((chat) => chat.kind === 'room');
	const second = others.filter((chat) => chat.kind === 'room');
	const rest = [...list, ...others].filter((chat) => chat.kind !== 'room');
	return [...first, ...second, ...rest];
}

/** Who reads the private chat with `id`: whoever follows one of its two as well. */
function privateSubtitle(source: ChatSource, id: string): string {
	const now = source.followLog?.some(
		({ player, reads }) =>
			reads?.some((read) => read.until === undefined) && (player === id || player === source.you)
	);
	if (now) return t('voice.chat.privateFollowed');
	return source.keepsChat
		? t('voice.chat.privateKept', { name: speakerName(source, id) })
		: t('voice.chat.private');
}

/**
 * A private chat's `lines` with one where someone started to read along or stopped: someone
 * follows whoever it is `with`, or `you` (core/sync/room-follow.ts).
 */
function withFollows(
	source: ChatSource,
	id: string,
	lines: readonly ChatLine[]
): readonly ChatLine[] {
	const follows = source.followLog?.filter((f) => f.player === id || f.player === source.you);
	if (!follows?.length || !lines.length) return lines;
	const events = follows.flatMap(({ follower, player, name, reads = [] }): ChatLine[] => {
		const line = (kind: 'follows' | 'unfollows', at: number): ChatLine => ({
			id: `${kind}:${follower}:${at}`,
			from: follower,
			text: name ?? t('voice.chat.someone'),
			at,
			scope: PRIVATE,
			event: { kind, who: [player] }
		});
		return reads.flatMap(({ since, until }) => [
			line('follows', since),
			...(until === undefined ? [] : [line('unfollows', until)])
		]);
	});
	return [...lines, ...events].sort((a, b) => a.at - b.at);
}

/**
 * What a line says happened in a game's chat: someone follows a player, or stopped, or another
 * Storyteller came, whose line has its own words (storyteller-desk.svelte.ts).
 */
export function happenedWords(source: Pick<ChatSource, 'names' | 'you'>, line: ChatLine): string {
	if (line.event?.kind === 'joined') return line.text;
	const player = line.event?.who?.[0] ?? '';
	const yours = player === source.you;
	const words = { follower: line.text, name: yours ? '' : speakerName(source, player) };
	return line.event?.kind === 'follows'
		? t(yours ? 'voice.chat.follows.you' : 'voice.chat.follows', words)
		: t('voice.chat.unfollows', words);
}

/** A followed player's chat's id: never one of this device's own, so each is read on its own. */
export const followedChat = (id: string): string => `followed:${id}`;

/**
 * The chats of the player this device follows, as that player's own device has them, to read
 * only: Town, the Storyteller, then everyone they have private messages with.
 */
function followedConversations(
	source: ChatSource,
	{ id: player, name, since, reads }: FollowedSpeaker,
	read: ReadMarks
): Conversation[] {
	// eslint-disable-next-line grim/names-as-badges -- the writing field's placeholder, which holds only text
	const closed = t('voice.chat.followedOnly', { name });
	const rest = { canSend: false, closed, readAs: player };
	const unread = (id: string, lines: readonly ChatLine[]) =>
		unreadIn(lines, player, read[followedChat(id)]);
	const list: Conversation[] = [];
	const lines = coverBlocked(source.followedLines ?? [], source.blocked);
	if (hasRoomChat(source.view) || lines.length) {
		// Town's from before they followed is this device's own, and so is a private talk's, which
		// it watches beside the player.
		const before = source.chat.filter((line) => line.scope !== TOWN || line.at < since);
		const said = lines.filter((line) => line.scope !== PRIVATE);
		const ids = new Set(said.map((line) => line.id));
		const all = [
			...coverBlocked(before, source.blocked).filter((line) => !ids.has(line.id)),
			...said
		].sort((a, b) => a.at - b.at);
		list.push({
			id: followedChat(ROOM_CHAT),
			kind: 'room',
			...roomTitle(source),
			lines: all,
			unread: unread(ROOM_CHAT, all),
			people: [],
			...rest
		});
	}
	const chats = new Map<string, ChatLine[]>();
	if (reads && source.privateChats[STORYTELLER])
		chats.set(STORYTELLER, [...source.privateChats[STORYTELLER]]);
	for (const line of lines) {
		const partner = reads && line.scope === PRIVATE ? privatePartner(line, player) : undefined;
		if (partner) chats.set(partner, [...(chats.get(partner) ?? []), line]);
	}
	const nameOf = (id: string) => speakerName(source, id);
	const others = [...chats].sort(([a], [b]) =>
		a === STORYTELLER ? -1 : b === STORYTELLER ? 1 : nameOf(a).localeCompare(nameOf(b))
	);
	for (const [id, said] of others)
		list.push({
			id: followedChat(id),
			kind: 'private',
			title: nameOf(id),
			subtitle: t('voice.chat.private'),
			lines: said,
			unread: unread(id, said),
			people: [],
			with: id,
			colour: source.colours?.[id],
			...rest
		});
	return list;
}

/** The chats of one call. */
function ownConversations(source: ChatSource, read: ReadMarks): Conversation[] {
	if (source.follows) return followedConversations(source, source.follows, read);
	const list: Conversation[] = [];
	const { you } = source;
	const roomLines = coverBlocked(source.chat, source.blocked);
	if (hasRoomChat(source.view) || source.chat.length) {
		list.push({
			id: roomChatId(source),
			kind: 'room',
			...roomTitle(source),
			lines: roomLines,
			canSend: source.canChat,
			unread: unreadIn(roomLines, you, read[roomChatId(source)]),
			people: peopleOf(roomPeople(source), source.chat, you)
		});
	}
	if (source.canSpectatorChat) {
		const lines = coverBlocked(source.spectatorChat, source.blocked);
		list.push({
			id: SPECTATOR_CHAT,
			kind: 'spectators',
			title: t('voice.chat.spectators'),
			subtitle: t(source.noStoryteller ? 'voice.chat.spectatorsOnly' : 'voice.chat.spectatorsWho'),
			lines,
			canSend: true,
			unread: unreadIn(lines, you, read[SPECTATOR_CHAT]),
			people: peopleOf(source.noStoryteller ? [] : [STORYTELLER], source.spectatorChat, you)
		});
	}
	const nameOf = (id: string) => speakerName(source, id);
	const people = [...new Set([...source.privateTo, ...Object.keys(source.privateChats)])]
		.filter((id) => id !== you)
		.sort((a, b) =>
			a === STORYTELLER ? -1 : b === STORYTELLER ? 1 : nameOf(a).localeCompare(nameOf(b))
		);
	for (const id of people) {
		const lines = coverBlocked(source.privateChats[id] ?? [], source.blocked);
		list.push({
			id,
			kind: 'private',
			title: nameOf(id),
			subtitle: privateSubtitle(source, id),
			lines: withFollows(source, id, lines),
			canSend: source.privateTo.includes(id),
			// Each player's chat is with all the Storytellers together.
			unread: unreadIn(lines, isStoryteller(you) ? STORYTELLER : you, read[id]),
			people: [id],
			with: id,
			colour: source.colours?.[id]
		});
	}
	return list;
}

/**
 * The chats as the list shows them: the ones many people read, then whoever wrote or was written
 * to last (Trevor's pick of the Back arrow, 2026-12-23), then the rest as they were.
 */
export function latestFirst(chats: readonly Conversation[]): Conversation[] {
	const last = (chat: Conversation) =>
		chat.kind === 'private' ? (chat.lines.at(-1)?.at ?? 0) : Number.MAX_VALUE;
	return [...chats].sort((a, b) => last(b) - last(a));
}

/** The face of a chat that is neither one person's nor a place's (ChatFace). */
export function chatIcon(chat: Pick<Conversation, 'kind'>): IconSlot | undefined {
	return chat.kind === 'spectators' ? 'watchers' : undefined;
}

/** Lines from others this device hasn't read, in every chat: the Chat button's count. */
export function unreadCount(source: ChatSource, read: ReadMarks = {}): number {
	return conversationsOf(source, read).reduce((sum, chat) => sum + chat.unread, 0);
}

/** A line in a few words, for the list, a quote or a report: a card says what it is. */
export function lineWords(line: ChatLine): string {
	if (line.covered) return t('voice.chat.covered');
	return line.card
		? t('voice.chat.card.words', { kind: t(`voice.chat.card.${line.card}`), name: line.text })
		: line.text;
}
