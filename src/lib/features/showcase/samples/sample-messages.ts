/** The sample account's chats, and what writing, reacting and pinning do to them. */
import {
	editLine,
	pinLine,
	reactLine,
	type ChatCard,
	type ChatLine
} from '#lib/core/sync/chat-lines.ts';
import type { Reaction } from '#lib/core/sync/room-chat.ts';
import {
	ACCOUNT_SCOPE,
	type AccountChat,
	type MessageAction,
	type MessagesResponse,
	type OpenedChat,
	type SentLine,
	type StartedChat
} from '#lib/core/protocol/messages/messages-protocol.ts';
import { ago, DAY, HOUR, idOf, MINUTE, nameOf, person, you } from './sample-people.ts';

type Extra = Pick<ChatLine, 'reactions' | 'pinned' | 'card' | 'replyTo'>;

let made = 0;
const line = (from: string, before: number, text: string, extra: Extra = {}): ChatLine => ({
	id: `sample-line-${++made}`,
	from: from === you.id ? from : idOf(from),
	text,
	at: ago(before),
	scope: ACCOUNT_SCOPE,
	...extra
});
const ANA = 'sample-chat-ana';
const TABLE = 'sample-chat-table';

const question = line(
	'Ana',
	26 * MINUTE,
	'Are we still on for Friday? I can bring a sixth player.'
);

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
		line('Ben', 2 * DAY, 'Friday at seven, my place. Bring snacks.', {
			pinned: true,
			reactions: { '👍': [idOf('Ana'), idOf('Cat'), you.id] }
		}),
		line('Cat', DAY, 'I can run the first game if nobody else wants to.'),
		line('Ben', 3 * HOUR, 'Please do. I want to play for once.', {
			reactions: { '❤️': [idOf('Cat')] }
		}),
		line('Cat', 2 * HOUR, 'Then it is settled. No sleeping at the table this time.')
	]
};

const chat = (from: Omit<AccountChat, 'last' | 'lastFrom' | 'lastIn'>): AccountChat => {
	const last = lines[from.id].at(-1);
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
	})
];

export const sampleChats = (): MessagesResponse => ({ chats });

/** What the actions sample here are asked with; each uses its own part (`MESSAGE_ACTIONS`). */
interface Asked {
	chat?: string;
	ids?: string[];
	name?: string;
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

const update = (id: string, patch: Partial<AccountChat>): MessagesResponse => {
	chats = chats.map((one) => (one.id === id ? { ...one, ...patch } : one));
	return { chats };
};

function start(ids: readonly string[], name: string): StartedChat {
	const found =
		ids.length === 1 && chats.find((one) => one.kind === 'pair' && one.people[0]?.id === ids[0]);
	if (found) return { chats, chat: found.id };
	const id = `sample-chat-${++made}`;
	lines[id] = [];
	const people = ids.map((one) => person(nameOf(one)));
	const kind = ids.length === 1 ? 'pair' : 'several';
	chats = [{ id, kind, name, people, members: ids.length + 1, unread: 0 }, ...chats];
	return { chats, chat: id };
}

/** What `action` answers, or undefined for one the samples don't have. */
export function actOnMessages(
	action: MessageAction,
	{ chat: id = '', line: on = '', ...asked }: Asked
): MessagesResponse | StartedChat | OpenedChat | SentLine | object | undefined {
	if (action === 'start') return start(asked.ids ?? [], asked.name ?? '');
	const held = lines[id];
	if (!held) return undefined;
	switch (action) {
		case 'open': {
			update(id, { unread: 0 });
			const people = [...(chats.find((one) => one.id === id)?.people ?? []), you];
			return { lines: held, people, more: false, pins: held.filter((one) => one.pinned) };
		}
		case 'send': {
			if (!asked.text) return undefined;
			const sent: ChatLine = {
				...line(you.id, 0, asked.text, asked.replyTo ? { replyTo: asked.replyTo } : {}),
				at: Date.now()
			};
			update(id, { last: sent, lastFrom: you, lastIn: id });
			return change(id, [...held, sent], sent.id);
		}
		case 'edit':
			return change(id, editLine(held, on, asked.text ?? '', Date.now()), on);
		case 'react':
			return asked.emoji && change(id, reactLine(held, on, you.id, asked.emoji, !!asked.on), on);
		case 'pin':
			return change(id, pinLine(held, on, !!asked.on), on);
		case 'delete': {
			lines[id] = held.filter((one) => one.id !== on);
			const last = lines[id].at(-1);
			update(id, { last });
			return {};
		}
		case 'read':
			update(id, { unread: 0 });
			return {};
		case 'notify':
			return update(id, { notify: asked.on ? true : undefined });
		case 'leave':
			chats = chats.filter((one) => one.id !== id);
			return { chats };
		default:
			return undefined;
	}
}
