<script lang="ts">
	import type { Reaction } from '#lib/core/sync/room-chat.ts';
	import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import ChatList from '#lib/features/voice/chat/ChatList.svelte';
	import ChatThread, { type KeptChat } from '#lib/features/voice/chat/ChatThread.svelte';
	import type { ChatHost } from '#lib/features/voice/chat/conversations.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { watchRootFont } from '#lib/ui/root-font.svelte.ts';
	import AskedChat from './AskedChat.svelte';
	import CardPickers from './CardPickers.svelte';
	import ChannelsNotice from './ChannelsNotice.svelte';
	import { ChatCards } from './chat-cards.svelte.ts';
	import { chatOf } from './chat-changes.ts';
	import ChatDetails from './ChatDetails.svelte';
	import ChatEvent from './ChatEvent.svelte';
	import {
		chatTitle,
		conversationOf,
		nameOf,
		openConversation,
		waitingBeside
	} from './chat-view.ts';
	import { messages } from './messages.svelte.ts';
	import type { ChatChannel, ChatPerson } from '#lib/core/protocol/messages/messages-protocol.ts';
	import NamePanel from './NamePanel.svelte';
	import { namingOf } from './naming.ts';
	import NewChat from './NewChat.svelte';

	/**
	 * The account's chats in the game chat's own screens (ChatList, ChatThread): the list beside
	 * the open chat where there is room, one at a time on a phone (Trevor picked it, 2026-12-22).
	 */
	let { composing = $bindable() }: { composing: boolean } = $props();

	/** The width, in rem, from which the list and a chat fit side by side. */
	const WIDE_REM = 44;
	const font = watchRootFont();
	let width = $state(0);
	const wide = $derived(width >= WIDE_REM * font.current);

	const me = $derived(account.user?.id);
	const chats = $derived(messages.chats ?? []);
	// Beside the list there is always a chat: the newest, until another is opened.
	const picked = $derived(messages.shown ? chatOf(chats, messages.shown) : undefined);
	const current = $derived(picked ?? (wide ? chats[0] : undefined));
	/** The open chat's id, or its channel's: what its lines are kept and sent by. */
	const currentId = $derived(picked ? messages.shown : (current?.lastIn ?? current?.id));
	/** The chat shared with whoever asks this account into the open one. */
	const sharedChat = $derived(current?.sharedChat ? chatOf(chats, current.sharedChat) : undefined);
	const joined = $derived(!!current && !current.notJoined);
	$effect(() => {
		messages.show(currentId);
		if (currentId && joined) void messages.open(currentId).catch(failed);
	});
	// Off this page, new lines count as unread again.
	$effect(() => () => messages.show(undefined));

	const list = $derived(chats.map((chat) => conversationOf(chat, me)));
	const opened = $derived(currentId ? messages.lines(currentId) : undefined);
	const shown = $derived(
		current && currentId ? openConversation(current, currentId, me, opened) : undefined
	);
	const people = $derived<ChatPerson[]>([
		...chats.flatMap((chat) => [...chat.people, ...(chat.lastFrom ? [chat.lastFrom] : [])]),
		...messages.typing,
		...(opened?.people ?? []),
		...(account.user ? [account.user] : [])
	]);
	const names = $derived(Object.fromEntries(people.map((person) => [person.id, nameOf(person)])));
	const byId = $derived(new Map(people.map((person) => [person.id, person])));
	const back = $derived(
		wide
			? undefined
			: { waiting: waitingBeside(list, currentId), onBack: () => messages.show(undefined) }
	);

	let busy = $state(false);
	let refused = $state(false);
	let changeRefused = $state(false);
	let detailsOpen = $state(false);
	let adding = $state(false);
	let naming = $state(false);
	/** The channel being renamed; none while adding one. */
	let renamed = $state<ChatChannel>();
	let leaving = $state(false);
	let blocking = $state<ChatLine>();
	let confirmBlock = $state(false);
	let deleting = $state<ChatLine>();
	let confirmDelete = $state(false);
	$effect(() => {
		void currentId;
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
			await messages.send(currentId!, text, replyTo);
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
			change(messages.react(currentId!, line, emoji, on)),
		edit: (line: string, text: string) => change(messages.edit(currentId!, line, text)),
		pinLine: (line: string, on: boolean) => void messages.pin(currentId!, line, on).catch(failed),
		say: send,
		message: (_to: string, text: string, replyTo?: string) => send(text, replyTo),
		sayToSpectators: () => false,
		typists: messages.typists
	});
	const cards = new ChatCards(() => currentId, failed);
	const kept = $derived<KeptChat>({
		profileOf: (id) => byId.get(id) ?? null,
		earlier: opened?.more ? () => messages.earlier(currentId!).catch(failed) : undefined,
		mayDelete: (line) => line.from === me || !!current?.owner,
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
		refOf: (line) => ({ chat: currentId ?? '', line: line.id }),
		event: happened
	});
</script>

{#snippet happened(line: ChatLine)}<ChatEvent {line} you={me} {names} />{/snippet}
{#snippet end()}
	<IconButton icon="info" label={t('messages.details')} onclick={() => (detailsOpen = true)} />
{/snippet}

<!-- Measured outside .messages, whose margins depend on the answer. -->
<div class="room" bind:clientWidth={width}>
	<div class="messages" class:wide data-testid="messages">
		{#if wide || !shown}
			<div class="list">
				{#if messages.chats}
					<ChatList
						chats={list}
						{names}
						pictures={{}}
						you={me}
						current={currentId}
						onOpen={(id) => messages.show(id)}
					/>
				{:else}
					<p class="loading">{messages.error || t('friends.loading')}</p>
				{/if}
			</div>
		{/if}
		{#if shown && current?.notJoined}
			<AskedChat
				chat={shown}
				by={current.askedBy}
				shared={sharedChat && chatTitle(sharedChat)}
				history={!!current.history}
				group={current.kind === 'group'}
				{busy}
				{back}
				end={current.owner ? end : undefined}
				onAnswer={(join) => void run(() => messages.answer(current.id, join))}
			/>
		{:else if shown}
			<ChatThread call={host} chat={shown} {wide} {back} {end} {kept} />
		{/if}
	</div>
</div>

<NewChat bind:open={composing} {wide} />
<CardPickers {cards} {wide} />
{#if current && currentId && (joined || current.owner)}
	{@const chat = current}
	{@const thread = currentId}
	<ChatDetails
		bind:open={detailsOpen}
		{wide}
		{chat}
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
		onName={(channel) => {
			detailsOpen = false;
			renamed = channel;
			naming = true;
		}}
	/>
	<NamePanel
		bind:open={naming}
		{wide}
		naming={namingOf(chat, renamed)}
		{busy}
		{run}
		onClose={() => (detailsOpen = true)}
	/>
	<ChannelsNotice {chat} {wide} onLeave={() => (leaving = true)} />
	<NewChat bind:open={adding} {wide} to={chat} />
	<ConfirmDialog
		bind:open={leaving}
		danger
		title={t('messages.leave.title', { name: chatTitle(chat) })}
		description={t(chat.kind === 'group' ? 'messages.leave.groupText' : 'messages.leave.text')}
		onConfirm={() => void run(() => messages.leave(chat.id))}
	/>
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

<style>
	.room {
		block-size: 100%;
		min-block-size: 0;
	}
	/* The chats reach the screen's edges, as the game's chat does (Page's `full`). */
	.messages {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		block-size: 100%;
		min-block-size: 0;
	}
	.messages.wide {
		grid-template-columns: minmax(16rem, 22rem) minmax(0, 1fr);
		overflow: hidden;
	}
	.list {
		display: grid;
		min-block-size: 0;
	}
	.wide .list {
		border-inline-end: 1px solid var(--border);
	}
	.loading {
		margin: 0;
		padding: var(--space-3);
		color: var(--on-surface-muted);
	}
</style>
