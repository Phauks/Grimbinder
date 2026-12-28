/**
 * The signed-in account's messages (Trevor, 2026-12-22), from `worker/messages/`: its chats,
 * loaded when someone signs in and when the app comes back to the front, and the lines of those
 * opened since. While the app is on the screen, new lines arrive as they are sent (live.ts).
 */
import type { Reaction } from '#lib/core/sync/room-chat.ts';
import { AccountApiError, call } from '#lib/features/account/account-api.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { friends } from '#lib/features/friends/friends.svelte.ts';
import { inSampleFrame } from '#lib/features/room/host-storage.ts';
import { Typists } from '#lib/features/voice/chat/typists.svelte.ts';
import { withoutBlocked } from '#lib/core/protocol/messages/blocked.ts';
import type { NewCard, OpenedCard } from '#lib/core/protocol/messages/cards-protocol.ts';
import {
	caughtUp,
	type Came,
	dropLine,
	chatOf,
	listLine,
	listRead,
	putEarlier,
	putLine,
	putRoot,
	threadsChanged
} from './chat-changes.ts';
import { channelNow } from '#lib/features/voice-channels/channel-now.svelte.ts';
import { rulingsLine } from '#lib/features/rulings/rulings-line.svelte.ts';
import { LiveMessages } from './live.ts';
import type { LayoutSection } from '#lib/core/protocol/messages/group-layout.ts';
import {
	chatAndChannel,
	messageActionApi,
	MESSAGES_API,
	threadId,
	threadRoot,
	type AccountChat,
	type ChatPerson,
	type LiveEvent,
	type MessageAction,
	type MessagesResponse,
	type OpenedChat,
	type SentLine,
	type StartedChat
} from '#lib/core/protocol/messages/messages-protocol.ts';

let chats = $state.raw<AccountChat[]>();
let opened = $state.raw<Record<string, OpenedChat>>({});
/** The chat on the screen, whose new lines are read as they come. */
let shown = $state<string>();
/** The thread on the screen, alone or beside the channel its message is in. */
let thread = $state<string>();
let error = $state('');
/** The newest line the Worker was told is read, by chat. */
let readTo: Record<string, number> = {};
/** What came for each chat being opened now, for when its page is here. */
let opening: readonly { chat: string; came: Came[] }[] = [];
/** Bumped when the account changes, so an answer for the previous one is dropped. */
let generation = 0;

const live = new LiveMessages(onEvent, () => {
	void messages.load();
	rulingsLine.changed();
	channelNow.changed();
	for (const chat of [shown, thread]) if (chat) void messages.open(chat);
});

const act = <T>(action: MessageAction, body: object): Promise<T> =>
	call<T>(messageActionApi(action), 'POST', body);

/** Only a hint: one that can't go is let go. */
const typists = new Typists((chat, stop) => void act('typing', { chat, stop }).catch(() => {}));
/** Those who typed lately, by id: someone may type before they ever wrote. */
let typing = $state.raw<Readonly<Record<string, ChatPerson>>>({});

const visible = () => typeof document !== 'undefined' && document.visibilityState === 'visible';

/** Someone with nobody to write to, and no rulings to wait for, has no line open. */
function listenOrNot(): void {
	// The Features page's made-up friends never write.
	const someone =
		!inSampleFrame() && (!!chats?.length || !!friends.data?.friends.length || rulingsLine.needed);
	if (account.status === 'signed-in' && visible() && someone) live.start();
	else live.stop();
}

function keep(response: MessagesResponse): void {
	chats = response.chats;
	error = '';
	// A channel that was deleted while it was open leaves the group's first in its place.
	if (shown && !chatOf(chats, shown)) shown = chatAndChannel(shown).chat;
}

/** Runs `task` for the account signed in now; its answer is dropped if that changes meanwhile. */
async function forNow<T>(task: Promise<T>, then: (answer: T) => void): Promise<T> {
	const started = generation;
	const answer = await task;
	if (started === generation) then(answer);
	return answer;
}

function onEvent(event: LiveEvent): void {
	if (event.type === 'list') return void messages.load();
	if (event.type === 'rulings') return rulingsLine.changed();
	if (event.type === 'voice') return channelNow.changed(event.chat);
	const open = opened[event.chat];
	const came = (one: Came) => {
		for (const page of opening) if (page.chat === event.chat) page.came.push(one);
	};
	if (event.type === 'deleted') {
		came({ deleted: event.line });
		if (open) {
			opened = { ...opened, [event.chat]: dropLine(open, event.line) };
		}
		const on = threadId(event.chat, event.line);
		if (opened[on]) opened = { ...opened, [on]: putRoot(opened[on], undefined) };
		const last = chatOf(chats ?? [], event.chat)?.last?.id === event.line;
		if (last || threadsChanged(chats ?? [], event.chat, event.line)) void messages.load();
		return;
	}
	const blocked = new Set(friends.data?.blocked.map((other) => other.id));
	if (event.type === 'typing') {
		const { by } = event;
		if (blocked.has(by.id) || by.id === account.user?.id) return;
		if (event.stop) return typists.remove(event.chat, by.id);
		typing = { ...typing, [by.id]: by };
		return typists.add(event.chat, by.id);
	}
	// A line new here is what they typed; an edit, a reaction or a pin of an older one isn't.
	if (!open?.lines.some((line) => line.id === event.line.id)) {
		typists.remove(event.chat, event.line.from);
	}
	const [line] = withoutBlocked([event.line], blocked);
	if (!line) return;
	came({ line, by: event.by, about: event.about });
	if (open) opened = { ...opened, [event.chat]: putLine(open, line, event.by, event.about) };
	const on = opened[threadId(event.chat, line.id)];
	if (on) opened = { ...opened, [threadId(event.chat, line.id)]: putRoot(on, line, event.by) };
	if (!chats || !chatOf(chats, event.chat) || threadsChanged(chats, event.chat)) {
		return void messages.load();
	}
	chats = listLine(chats, event.chat, line, event.by, {
		me: account.user?.id,
		shown: shown === event.chat || thread === event.chat
	});
}

/**
 * Where a line is, for what is done to it: the message a thread is on shows in the thread, and
 * is in its channel.
 */
function placeOf(chat: string, line: string): string {
	return (threadRoot(chat) === line && opened[chat]?.on) || chat;
}

export const messages = {
	placeOf,
	/** Undefined until loaded, and while signed out. */
	get chats(): AccountChat[] | undefined {
		return chats;
	},
	/** Why the chats couldn't be loaded; empty when they were. */
	get error(): string {
		return error;
	},
	/** Chats outside groups with something unread, and those this account was asked into. */
	get waiting(): number {
		return (
			chats?.filter((chat) => chat.kind !== 'group' && (chat.unread > 0 || chat.askedBy)).length ??
			0
		);
	},
	/** Groups with something unread. */
	get groupsWaiting(): number {
		return chats?.filter((chat) => chat.kind === 'group' && chat.unread > 0).length ?? 0;
	},
	/** Who types in each chat now. */
	typists,
	/** Those who typed lately, for their names and avatars. */
	get typing(): readonly ChatPerson[] {
		return Object.values(typing);
	},
	/** The lines of a chat opened since the app started. */
	lines(chat: string): OpenedChat | undefined {
		return opened[chat];
	},
	get shown(): string | undefined {
		return shown;
	},
	/** Shows a chat, or a channel or thread by its own id; or on a phone the list. */
	show(chat: string | undefined): void {
		if (chat && threadRoot(chat)) thread = chat;
		else shown = chat;
	},
	/** A chat, channel or thread left the screen. */
	hide(chat: string): void {
		if (shown === chat) shown = undefined;
		if (thread === chat) thread = undefined;
	},
	async load(): Promise<void> {
		if (account.status !== 'signed-in') return;
		try {
			await forNow(call<MessagesResponse>(MESSAGES_API), keep);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
			if (!(e instanceof AccountApiError)) reportError(e, { area: 'friends', notify: false });
		}
	},
	/**
	 * A chat with one friend, new or not, or a new one with several; shows it. `from`: a chat
	 * whose people are asked too.
	 */
	async start(ids: string[], name = '', from?: string): Promise<void> {
		await forNow(act<StartedChat>('start', { ids, name, ...(from ? { from } : {}) }), (answer) => {
			keep(answer);
			shown = answer.chat;
		});
	},
	/** Its newest lines, which reads it. */
	async open(chat: string): Promise<void> {
		const here = { chat, came: [] as Came[] };
		opening = [...opening, here];
		try {
			await forNow(act<OpenedChat>('open', { chat }), (page) => {
				opened = { ...opened, [chat]: caughtUp(page, here.came) };
				readTo[chat] = page.lines.at(-1)?.at ?? 0;
				chats = chats && listRead(chats, chat);
			});
		} finally {
			opening = opening.filter((other) => other !== here);
		}
	},
	async earlier(chat: string): Promise<void> {
		const before = opened[chat]?.lines[0]?.id;
		if (!before) return;
		await forNow(act<OpenedChat>('open', { chat, before }), (page) => {
			if (opened[chat]) opened = { ...opened, [chat]: putEarlier(opened[chat], page) };
		});
	},
	async send(chat: string, text: string, replyTo?: string): Promise<void> {
		await change('send', { chat, text, ...(replyTo ? { replyTo } : {}) });
	},
	async sendCard(chat: string, card: NewCard): Promise<void> {
		await change('send', { chat, card });
	},
	/** Where a card leads. */
	openCard(chat: string, line: string): Promise<OpenedCard> {
		return act<OpenedCard>('open-card', { chat: placeOf(chat, line), line });
	},
	async edit(chat: string, line: string, text: string): Promise<void> {
		await change('edit', { chat, line, text });
	},
	async react(chat: string, line: string, emoji: Reaction, on: boolean): Promise<void> {
		await change('react', { chat, line, emoji, on });
	},
	async pin(chat: string, line: string, on: boolean): Promise<void> {
		await change('pin', { chat, line, on });
	},
	async delete(chat: string, line: string): Promise<void> {
		const at = placeOf(chat, line);
		await forNow(act('delete', { chat: at, line }), () =>
			onEvent({ type: 'deleted', chat: at, line })
		);
	},
	/** A line that came while the chat was on the screen is read; opening it read the rest. */
	async read(chat: string, at: number): Promise<void> {
		if (at <= (readTo[chat] ?? Infinity)) return;
		readTo[chat] = at;
		await act('read', { chat, at });
	},
	/** Blocks who wrote a line: their lines go from every chat here, and a chat of two leaves the list. */
	async block(chat: string, line: string): Promise<void> {
		await forNow(act<MessagesResponse>('block', { chat: placeOf(chat, line), line }), (answer) => {
			opened = {};
			keep(answer);
		});
		void friends.load();
		const here = shown && chatOf(chats ?? [], shown);
		if (shown && here && !here.notJoined) await messages.open(shown);
		if (thread) await messages.open(thread);
	},
	async answer(chat: string, join: boolean): Promise<void> {
		await forNow(act<MessagesResponse>('answer', { chat, join }), keep);
	},
	async add(chat: string, ids: string[]): Promise<void> {
		await forNow(act<MessagesResponse>('add', { chat, ids }), keep);
		reopen(chat);
	},
	async name(chat: string, name: string): Promise<void> {
		await forNow(act<MessagesResponse>('name', { chat, name }), keep);
		reopen(chat);
	},
	async leave(chat: string): Promise<void> {
		await forNow(act<MessagesResponse>('leave', { chat }), (answer) => {
			keep(answer);
			if (shown && chatAndChannel(shown).chat === chat) shown = undefined;
		});
	},
	async switchGroup(chat: string, off: boolean): Promise<void> {
		await forNow(act<MessagesResponse>('switch', { chat, off }), keep);
	},
	async addChannel(chat: string, name: string, voice = false): Promise<void> {
		await forNow(act<MessagesResponse>('add-channel', { chat, name, voice }), keep);
	},
	async renameChannel(channel: string, name: string): Promise<void> {
		await forNow(act<MessagesResponse>('rename-channel', { chat: channel, name }), keep);
	},
	/** Deletes a channel with its messages; whoever has it open is left in the group's first. */
	async deleteChannel(channel: string): Promise<void> {
		await forNow(act<MessagesResponse>('delete-channel', { chat: channel }), keep);
	},
	async addHeading(chat: string, name: string): Promise<void> {
		await forNow(act<MessagesResponse>('add-heading', { chat, name }), keep);
	},
	async renameHeading(chat: string, heading: number, name: string): Promise<void> {
		await forNow(act<MessagesResponse>('rename-heading', { chat, heading, name }), keep);
	},
	/** Its channels stay, with no heading. */
	async deleteHeading(chat: string, heading: number): Promise<void> {
		await forNow(act<MessagesResponse>('delete-heading', { chat, heading }), keep);
	},
	/** Puts a group's channels and headings in this order. */
	async arrange(chat: string, layout: readonly LayoutSection[]): Promise<void> {
		await forNow(act<MessagesResponse>('arrange', { chat, layout }), keep);
	},
	async mute(channel: string, on: boolean): Promise<void> {
		await forNow(act<MessagesResponse>('mute', { chat: channel, on }), keep);
	},
	async notify(chat: string, on: boolean): Promise<void> {
		await forNow(act<MessagesResponse>('notify', { chat, on }), keep);
	},
	async knowChannels(chat: string): Promise<void> {
		await forNow(act<MessagesResponse>('know-channels', { chat }), keep);
	}
};

/** The line that says what was just done here shows even where no line is open to bring it. */
function reopen(chat: string): void {
	if (shown === chat) void messages.open(chat).catch(() => {});
}

/** A line written or changed here: shown from the answer, not only once the live line says so. */
async function change(
	action: 'send' | 'edit' | 'react' | 'pin',
	{ chat: from, ...body }: { chat: string; line?: string } & Record<string, unknown>
): Promise<void> {
	const chat = body.line ? placeOf(from, body.line) : from;
	try {
		await forNow(act<SentLine>(action, { chat, ...body }), ({ line }) => {
			const user = account.user;
			if (!user) return;
			const by = { id: user.id, username: user.username, icon: user.icon };
			onEvent({ type: 'line', chat, line, by });
		});
	} catch (e) {
		// Closed since: the list says why.
		if (e instanceof AccountApiError && e.status === 409) void messages.load();
		throw e;
	}
}

if (typeof document !== 'undefined') {
	document.addEventListener('visibilitychange', () => {
		listenOrNot();
		if (visible()) void messages.load();
	});
	// The friends can come after the chats, or be the first there are.
	$effect.root(() => {
		$effect(listenOrNot);
	});
}

account.onChange((user) => {
	generation++;
	chats = undefined;
	opened = {};
	readTo = {};
	typists.clear();
	typing = {};
	shown = undefined;
	thread = undefined;
	error = '';
	live.stop();
	if (user) void messages.load();
});
// Often loaded once someone is already signed in (waiting.svelte.ts).
if (account.user) void messages.load();
