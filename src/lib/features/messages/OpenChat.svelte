<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { Reaction } from '#lib/core/sync/room-chat.ts';
	import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import type { ChatBack } from '#lib/features/voice/chat/ChatHead.svelte';
	import ChatThread, { type KeptChat } from '#lib/features/voice/chat/ChatThread.svelte';
	import type { ChatHost } from '#lib/features/voice/chat/conversations.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import AskedChat from './AskedChat.svelte';
	import CardPickers from './CardPickers.svelte';
	import ChannelsNotice from './ChannelsNotice.svelte';
	import { ChatCards } from './chat-cards.svelte.ts';
	import { chatOf } from './chat-changes.ts';
	import ChatDetails from './ChatDetails.svelte';
	import ChatEvent from './ChatEvent.svelte';
	import { chatTitle, nameOf, openConversation } from './chat-view.ts';
	import { messages } from './messages.svelte.ts';
	import {
		threadId,
		threadRoot,
		type AccountChat,
		type ChatPerson
	} from '#lib/core/protocol/messages/messages-protocol.ts';
	import NamePanel from './NamePanel.svelte';
	import { chatNaming } from './naming.ts';
	import NewChat from './NewChat.svelte';

	/**
	 * One of the account's chats, or a channel of a group's or a thread on a message there, open: its lines and where to type, or
	 * the question whether to join it, with its details and everything that asks first. Beside the
	 * list on Messages and beside the channels on a group's page.
	 */
	interface Props {
		chat: AccountChat;
		/** The chat's id, or its channel's or thread's: what its lines are kept and sent by. */
		thread: string;
		wide: boolean;
		back?: ChatBack;
		/** Closes it, for a thread beside its channel. */
		onClose?: () => void;
		/** Opens a thread by its id, in a group's channel. */
		onThread?: (id: string) => void;
	}
	let { chat, thread, wide, back, onClose, onThread }: Props = $props();

	const me = $derived(account.user?.id);
	const joined = $derived(!chat.notJoined);
	const isThread = $derived(threadRoot(thread) !== undefined);
	// Derived, so it only changes with the id itself: the list it comes from is new each time a
	// chat is opened, and following that would open this one again and again.
	const id = $derived(thread);
	$effect(() => {
		messages.show(id);
		if (joined) void messages.open(id).catch(failed);
	});
	// Off the screen, new lines count as unread again.
	onDestroy(() => messages.hide(id));

	/** The chat shared with whoever asks this account into this one. */
	const sharedChat = $derived(
		chat.sharedChat ? chatOf(messages.chats ?? [], chat.sharedChat) : undefined
	);
	const opened = $derived(messages.lines(thread));
	const shown = $derived({
		...openConversation(chat, thread, me, opened),
		// Beside its channel, a thread needn't say which that is.
		...(onClose ? { subtitle: t('messages.thread') } : {})
	});
	const people = $derived<ChatPerson[]>([
		...chat.people,
		...(chat.lastFrom ? [chat.lastFrom] : []),
		...messages.typing,
		...(opened?.people ?? []),
		...(account.user ? [account.user] : [])
	]);
	const names = $derived(Object.fromEntries(people.map((person) => [person.id, nameOf(person)])));
	const byId = $derived(new Map(people.map((person) => [person.id, person])));

	let busy = $state(false);
	let refused = $state(false);
	let changeRefused = $state(false);
	let detailsOpen = $state(false);
	let adding = $state(false);
	let naming = $state(false);
	let leaving = $state(false);
	let blocking = $state<ChatLine>();
	let confirmBlock = $state(false);
	let deleting = $state<ChatLine>();
	let confirmDelete = $state(false);
	$effect(() => {
		void id;
		refused = false;
		changeRefused = false;
	});

	function failed(e: unknown): void {
		toast(t('messages.failed'), e instanceof Error ? e.message : String(e));
	}
	async function run(task: () => Promise<void>): Promise<void> {
		busy = true;
		try {
			await task();
		} catch (e) {
			failed(e);
		} finally {
			busy = false;
		}
	}

	async function send(text: string, replyTo?: string): Promise<boolean> {
		refused = false;
		try {
			await messages.send(thread, text, replyTo);
			return true;
		} catch {
			refused = true;
			return false;
		}
	}
	function change(task: Promise<void>): void {
		changeRefused = false;
		task.catch(() => (changeRefused = true));
	}
	/** This chat as ChatThread writes in it. */
	const host = $derived<ChatHost>({
		you: me,
		names,
		pictures: {},
		code: undefined,
		desk: undefined,
		changeRefused,
		chatRefused: refused,
		privateRefused: refused,
		spectatorChatRefused: false,
		markRead: (id: string, at: number) => {
			const last = opened?.lines.at(-1);
			if (last && last.from !== me) void messages.read(id, at).catch(() => {});
		},
		react: (line: string, emoji: Reaction, on: boolean) =>
			change(messages.react(thread, line, emoji, on)),
		edit: (line: string, text: string) => change(messages.edit(thread, line, text)),
		pinLine: (line: string, on: boolean) => void messages.pin(thread, line, on).catch(failed),
		say: send,
		message: (_to: string, text: string, replyTo?: string) => send(text, replyTo),
		sayToSpectators: () => false,
		typists: messages.typists
	});
	const cards = new ChatCards(() => thread, failed);
	const kept = $derived<KeptChat>({
		profileOf: (id) => byId.get(id) ?? null,
		earlier: opened?.more ? () => messages.earlier(thread).catch(failed) : undefined,
		mayDelete: (line) => line.from === me || !!chat.owner,
		onDelete: (line) => {
			deleting = line;
			confirmDelete = true;
		},
		onBlock: (line) => {
			blocking = line;
			confirmBlock = true;
		},
		attach: cards.items,
		onCard: (line) => void cards.follow(line),
		cardOver: (line) => cards.isOver(line),
		refOf: (line) => ({ chat: messages.placeOf(thread, line.id), line: line.id }),
		onThread: onThread && !isThread ? (line) => onThread(threadId(thread, line.id)) : undefined,
		event: happened
	});
</script>

{#snippet happened(line: ChatLine)}<ChatEvent {line} you={me} {names} />{/snippet}
{#snippet end()}
	{#if onClose}
		<IconButton icon="close" label={t('common.close')} onclick={onClose} />
	{:else if !isThread}
		<IconButton icon="info" label={t('messages.details')} onclick={() => (detailsOpen = true)} />
	{/if}
{/snippet}

{#if joined}
	<ChatThread call={host} chat={shown} {wide} {back} {end} {kept} />
{:else}
	<AskedChat
		chat={shown}
		by={chat.askedBy}
		shared={sharedChat && chatTitle(sharedChat)}
		history={!!chat.history}
		group={chat.kind === 'group'}
		{busy}
		{back}
		end={chat.owner ? end : undefined}
		onAnswer={(join) => void run(() => messages.answer(chat.id, join))}
	/>
{/if}

<CardPickers {cards} {wide} />
{#if !isThread && (joined || chat.owner)}
	<ChatDetails
		bind:open={detailsOpen}
		{wide}
		{chat}
		channel={chat.channels?.find((channel) => channel.id === thread)}
		{busy}
		onAdd={() => {
			detailsOpen = false;
			adding = true;
		}}
		onLeave={() => {
			detailsOpen = false;
			leaving = true;
		}}
		onSwitch={(off) => run(() => messages.switchGroup(chat.id, off))}
		{run}
		onName={() => {
			detailsOpen = false;
			naming = true;
		}}
	/>
	<ChannelsNotice {chat} {wide} onLeave={() => (leaving = true)} />
	{#if chat.kind !== 'group'}
		<NamePanel
			bind:open={naming}
			{wide}
			naming={chatNaming(chat)}
			{busy}
			{run}
			onClose={() => (detailsOpen = true)}
		/>
		<NewChat bind:open={adding} {wide} to={chat} />
	{/if}
	<ConfirmDialog
		bind:open={leaving}
		danger
		title={t('messages.leave.title', { name: chatTitle(chat) })}
		description={t(chat.kind === 'group' ? 'messages.leave.groupText' : 'messages.leave.text')}
		onConfirm={() => void run(() => messages.leave(chat.id))}
	/>
{/if}
{#if joined}
	<ConfirmDialog
		bind:open={confirmBlock}
		danger
		title={t('friends.confirmBlock.title', { name: names[blocking?.from ?? ''] ?? '' })}
		description={t('messages.block.text')}
		onConfirm={() => {
			const line = blocking;
			if (line) void run(() => messages.block(thread, line.id));
		}}
	/>
	<ConfirmDialog
		bind:open={confirmDelete}
		danger
		title={t('messages.delete.title')}
		description={t('messages.delete.text')}
		onConfirm={() => {
			const line = deleting;
			if (line) void run(() => messages.delete(thread, line.id));
		}}
	/>
{/if}
