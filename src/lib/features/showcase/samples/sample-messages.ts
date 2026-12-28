/** The sample account's chats, and what writing, reacting and pinning do to them. */
import {
	editLine,
	pinLine,
	reactLine,
	type ChatCard,
	type ChatEvent,
	type ChatLine
} from '#lib/core/sync/chat-lines.ts';
import type { Reaction } from '#lib/core/sync/room-chat.ts';
import type { ChannelsNow } from '#lib/core/sync/voice-channel.ts';
import {
	ACCOUNT_SCOPE,
	channelId,
	chatAndChannel,
	groupChatId,
	threadId,
	threadName,
	threadRoot,
	type AccountChat,
	type MessageAction,
	type MessagesResponse,
	type OpenedChat,
	type SentLine,
	type StartedChat
} from '#lib/core/protocol/messages/messages-protocol.ts';
import { chatOf, listRead } from '#lib/features/messages/chat-changes.ts';
import { SAMPLE_GROUP } from './sample-groups.ts';
import { ago, DAY, HOUR, idOf, MINUTE, nameOf, person, you } from './sample-people.ts';

type Extra = Pick<ChatLine, 'reactions' | 'pinned' | 'card' | 'replyTo' | 'replies'>;

let made = 0;
const line = (from: string, before: number, text: string, extra: Extra = {}): ChatLine => ({
	// A number, as the server's are: a thread is found by it.
	id: String(++made),
	from: from === you.id ? from : idOf(from),
	text,
	at: ago(before),
	scope: ACCOUNT_SCOPE,
	...extra
});
/** Everyone who writes in them. */
const ALL = ['Ana', 'Ben', 'Cat', 'Dev'].map((name) => person(name));
/** A line that says something happened. */
const happened = (from: string, before: number, event: ChatEvent, text = ''): ChatLine => ({
	...line(from, before, text),
	event
});
const ANA = 'sample-chat-ana';
const TABLE = 'sample-chat-table';
const CAFE = groupChatId(SAMPLE_GROUP);
const CAFE_GAMES = channelId(CAFE, 1);
const CAFE_SNACKS = channelId(CAFE, 2);
const CAFE_TALK = channelId(CAFE, 3);
const CAFE_CRAFT = channelId(CAFE, 4);

const question = line(
	'Ana',
	26 * MINUTE,
	'Are we still on for Friday? I can bring a sixth player.'
);

const wording = line('Ana', 5 * HOUR, 'I have a new script to try. Seven players would be ideal.', {
	replies: { [idOf('Dev')]: 1, [idOf('Ana')]: 1 }
});
const THREAD = threadId(CAFE, wording.id);

const lines: Record<string, ChatLine[]> = {
	[ANA]: [
		line('Ana', DAY + 2 * HOUR, 'Good game last night. I never suspected you.', {
			reactions: { '😂': [you.id] }
		}),
		line(you.id, DAY + HOUR, 'That was the plan.'),
		question,
		line(you.id, 24 * MINUTE, 'Yes, doors at seven. A sixth is perfect.', {
			replyTo: question.id,
			pinned: true
		}),
		line('Ana', 20 * MINUTE, 'I made us something new to play.'),
		line('Ana', 19 * MINUTE, 'Lanterns Out', { card: 'script' as ChatCard })
	],
	[TABLE]: [
		happened('Ben', 3 * DAY, { kind: 'started', who: [you.id, idOf('Ana')] }),
		happened(you.id, 3 * DAY - HOUR, { kind: 'joined' }),
		happened('Ana', 3 * DAY - 2 * HOUR, { kind: 'joined' }),
		line('Ben', 2 * DAY, 'Friday at seven, my place. Bring snacks.', {
			pinned: true,
			reactions: { '👍': [idOf('Ana'), idOf('Cat'), you.id] }
		}),
		happened('Ben', DAY + 2 * HOUR, { kind: 'asked', who: [idOf('Cat')], history: true }),
		happened('Cat', DAY + HOUR, { kind: 'joined' }),
		line('Cat', DAY, 'I can run the first game if nobody else wants to.'),
		line('Ben', 3 * HOUR, 'Please do. I want to play for once.', {
			reactions: { '❤️': [idOf('Cat')] }
		}),
		line('Cat', 2 * HOUR, 'Then it is settled. No sleeping at the table this time.')
	],
	[CAFE]: [
		line('Ben', 6 * DAY, 'Welcome! We play every Thursday from six.', { pinned: true }),
		line('Dev', 2 * DAY, 'Hi all, first time this week.')
	],
	[CAFE_GAMES]: [wording, line('Cat', 4 * HOUR, 'Count me in.')],
	[THREAD]: [line('Dev', 3 * HOUR, 'Is it a long one?'), line('Ana', 2 * HOUR, 'About an hour.')],
	[CAFE_SNACKS]: [line(you.id, DAY, 'I’ll bring pretzels.')]
};

const chat = (from: Omit<AccountChat, 'last' | 'lastFrom' | 'lastIn'>): AccountChat => {
	const last = lines[from.id].findLast((one) => !one.event);
	const lastFrom = [...from.people, you].find((one) => one.id === last?.from);
	return { ...from, last, lastIn: from.id, ...(lastFrom ? { lastFrom } : {}) };
};

let chats: AccountChat[] = [
	chat({ id: ANA, kind: 'pair', name: '', people: [person('Ana')], members: 2, unread: 2 }),
	chat({
		id: TABLE,
		kind: 'several',
		name: 'Friday table',
		people: [person('Ana'), person('Ben'), person('Cat')],
		members: 4,
		unread: 0,
		notify: true
	}),
	chat({
		id: CAFE,
		kind: 'group',
		name: 'Harbor Cafe Thursdays',
		people: [],
		members: 5,
		unread: 2,
		channels: [
			{ id: CAFE, name: 'welcome', unread: 0 },
			{ id: CAFE_GAMES, name: 'this-week', unread: 2, heading: 1 },
			{ id: CAFE_SNACKS, name: 'snacks', unread: 0, heading: 1 },
			{ id: CAFE_TALK, name: 'Lounge', unread: 0, voice: true, heading: 2 },
			{ id: CAFE_CRAFT, name: 'Making scripts', unread: 0, voice: true, heading: 2 }
		],
		threads: [{ id: THREAD, name: threadName(wording.text), unread: 0, on: CAFE_GAMES }],
		headings: [
			{ id: 1, name: 'Game nights' },
			{ id: 2, name: 'Voice' }
		]
	})
];

export const sampleChats = (): MessagesResponse => ({ chats });

/** Who is in the group's voice channels, and a game started from one: its code opens no room. */
export const sampleChannels = (): ChannelsNow => ({
	[CAFE_TALK]: { people: ['Ana', 'Ben', 'Dev'].map((name) => ({ username: name, icon: null })) },
	[CAFE_CRAFT]: { people: [], game: { by: 'Cass', code: '', here: 6 } }
});

/** What the actions sample here are asked with; each uses its own part (`MESSAGE_ACTIONS`). */
interface Asked {
	chat?: string;
	ids?: string[];
	name?: string;
	from?: string;
	line?: string;
	text?: string;
	replyTo?: string;
	emoji?: Reaction;
	on?: boolean;
}

function change(id: string, next: readonly ChatLine[], changed: string): SentLine {
	lines[id] = [...next];
	const found = lines[id].find((one) => one.id === changed);
	if (!found) throw new Error(`no line ${changed}`);
	return { line: found };
}

/** The chat or channel `id` is read. */
const read = (id: string): MessagesResponse => {
	chats = listRead(chats, id);
	return { chats };
};

/** A channel of the sample group is left out of what is unread, or not. */
const mute = (id: string, on: boolean): MessagesResponse => {
	const channels = chatOf(chats, id)?.channels?.map((one) =>
		one.id === id ? { ...one, muted: on || undefined } : one
	);
	return update(chatAndChannel(id).chat, { channels });
};

const update = (id: string, patch: Partial<AccountChat>): MessagesResponse => {
	chats = chats.map((one) => (one.id === id ? { ...one, ...patch } : one));
	return { chats };
};

/** Your last line says what you just did; the people asked in haven't answered. */
function say(id: string, event: ChatEvent, text = ''): void {
	lines[id] = [...lines[id], happened(you.id, 0, event, text)];
}

function add(id: string, ids: readonly string[]): MessagesResponse {
	const held = chats.find((one) => one.id === id);
	say(id, { kind: 'asked', who: [...ids], history: true });
	return update(id, {
		people: [...(held?.people ?? []), ...ids.map((one) => person(nameOf(one)))],
		waiting: [...(held?.waiting ?? []), ...ids]
	});
}

function start(picked: readonly string[], name: string, from?: string): StartedChat {
	const here = chats.find((one) => one.id === from)?.people.map((one) => one.id) ?? [];
	const ids = [...new Set([...picked, ...here])];
	const found =
		ids.length === 1 && chats.find((one) => one.kind === 'pair' && one.people[0]?.id === ids[0]);
	if (found) return { chats, chat: found.id };
	const id = `sample-chat-${++made}`;
	lines[id] = [];
	const people = ids.map((one) => person(nameOf(one)));
	const kind = ids.length === 1 ? 'pair' : 'several';
	if (kind === 'several') say(id, { kind: 'started', who: ids });
	const waiting = kind === 'several' ? { waiting: ids, members: 1 } : { members: 2 };
	chats = [{ id, kind, name, people, unread: 0, ...waiting }, ...chats];
	return { chats, chat: id };
}

/** The message a thread is on, and its channel. */
function rootOf(id: string): Pick<OpenedChat, 'root' | 'on'> {
	const on = [CAFE, CAFE_GAMES, CAFE_SNACKS].find((channel) =>
		lines[channel].some((one) => one.id === threadRoot(id))
	);
	const root = on && lines[on].find((one) => one.id === threadRoot(id));
	return root ? { root, on } : {};
}

/** Something was written in the thread `id`, or deleted there: it is counted and listed. */
function counted(id: string): void {
	const { root, on } = rootOf(id);
	if (!root || !on) return;
	const replies: Record<string, number> = {};
	for (const { from } of lines[id]) replies[from] = (replies[from] ?? 0) + 1;
	lines[on] = lines[on].map((one) => (one === root ? { ...one, replies } : one));
	const others = chats.find((one) => one.id === CAFE)?.threads?.filter((one) => one.id !== id);
	const listed = { id, name: threadName(root.text), unread: 0, on };
	update(CAFE, { threads: [...(others ?? []), ...(lines[id].length ? [listed] : [])] });
}

/** What `action` answers, or undefined for one the samples don't have. */
export function actOnMessages(
	action: MessageAction,
	{ chat: id = '', line: on = '', ...asked }: Asked
): MessagesResponse | StartedChat | OpenedChat | SentLine | object | undefined {
	if (action === 'start') return start(asked.ids ?? [], asked.name ?? '', asked.from);
	if (rootOf(id).root) lines[id] ??= [];
	const held = lines[id];
	if (!held) return undefined;
	switch (action) {
		case 'open': {
			read(id);
			const people = [...ALL, you];
			const pins = held.filter((one) => one.pinned);
			return { lines: held, people, more: false, pins, ...rootOf(id) };
		}
		case 'send': {
			if (!asked.text) return undefined;
			const sent: ChatLine = {
				...line(you.id, 0, asked.text, asked.replyTo ? { replyTo: asked.replyTo } : {}),
				at: Date.now()
			};
			update(chatAndChannel(id).chat, { last: sent, lastFrom: you, lastIn: id });
			const answer = change(id, [...held, sent], sent.id);
			counted(id);
			return answer;
		}
		case 'edit':
			return change(id, editLine(held, on, asked.text ?? '', Date.now()), on);
		case 'react':
			return asked.emoji && change(id, reactLine(held, on, you.id, asked.emoji, !!asked.on), on);
		case 'pin':
			return change(id, pinLine(held, on, !!asked.on), on);
		case 'delete': {
			lines[id] = held.filter((one) => one.id !== on);
			const last = lines[id].findLast((one) => !one.event);
			update(chatAndChannel(id).chat, { last });
			counted(id);
			return {};
		}
		case 'read':
			read(id);
			return {};
		case 'mute':
			return mute(id, !!asked.on);
		case 'notify':
			return update(id, { notify: asked.on ? true : undefined });
		case 'add':
			return add(id, asked.ids ?? []);
		case 'name':
			say(id, { kind: 'named' }, asked.name);
			return update(id, { name: asked.name ?? '' });
		case 'leave':
			chats = chats.filter((one) => one.id !== id);
			return { chats };
		default:
			return undefined;
	}
}
