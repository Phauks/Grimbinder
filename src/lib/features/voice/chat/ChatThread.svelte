<script lang="ts">
	import { untrack } from 'svelte';
	import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
	import type { Mentionable } from '#lib/core/sync/chat-mentions.ts';
	import { REACTIONS, type Reaction } from '#lib/core/sync/room-chat.ts';
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import ChatBubble from './ChatBubble.svelte';
	import ChatComposer from './ChatComposer.svelte';
	import ChatReport from './ChatReport.svelte';
	import ChatFace from './ChatFace.svelte';
	import ChatHistory from './ChatHistory.svelte';
	import { speakerName, type Conversation } from './conversations.ts';
	import ReactionRow from './ReactionRow.svelte';

	/**
	 * One chat (Trevor picked "A: list of chats, then one chat", 2026-12-17): its lines, grouped
	 * by who said them, yours on the right, and where to type. Replying, reacting, editing your
	 * own lines and each line's edit history are here; the room passes them to the same people
	 * as the line (room-chat.ts).
	 */
	interface Props {
		call: VoiceCall;
		chat: Conversation;
		wide: boolean;
		/**
		 * On a phone, the chat's name is a drop-down of the other chats and All chats (Trevor: no
		 * Back buttons); `onOpen` with no id goes to the list.
		 */
		switcher?: { chats: readonly Conversation[]; onOpen: (id?: string) => void };
	}
	let { call, chat, wide, switcher }: Props = $props();

	let text = $state('');
	/**
	 * A player asks the Storyteller for a word in private (Trevor, 2026-10-27: "add a checkmark
	 * to request a storyteller consult"): in the Storyteller chat, from a player's side.
	 */
	let consult = $state(false);
	const consultable = $derived(
		chat.kind === 'private' && chat.id === STORYTELLER && call.you !== STORYTELLER && !!call.desk
	);
	let replyTo = $state<ChatLine>();
	let editing = $state<ChatLine>();
	/** A phone's line whose actions sheet is open. */
	let actionsFor = $state<ChatLine>();
	let actionsOpen = $state(false);
	/** Where there is room, the line whose tools stay shown (a tablet has no hover). */
	let selected = $state<string>();
	let reactFor = $state<ChatLine>();
	let reactAnchor = $state<HTMLElement>();
	let reactOpen = $state(false);
	let historyFor = $state<ChatLine>();
	let historyOpen = $state(false);
	/** The line a reply's quote just went to, marked for a moment. */
	let found = $state<string>();
	let list = $state<HTMLOListElement>();

	const nameOf = (id: string) => speakerName(call, id);
	const people = $derived<Mentionable[]>(chat.people.map((id) => ({ id, name: nameOf(id) })));
	/** Everyone a line here may mention, you too, so a mention of you is marked. */
	const named = $derived<Mentionable[]>(
		call.you ? [...people, { id: call.you, name: nameOf(call.you) }] : people
	);
	const byId = $derived(new Map(chat.lines.map((line) => [line.id, line])));
	const problem = $derived.by(() => {
		if (call.changeRefused) return t('voice.chat.notChanged');
		const refused =
			chat.kind === 'room'
				? call.chatRefused
				: chat.kind === 'spectators'
					? call.spectatorChatRefused
					: call.privateRefused;
		return refused ? t('voice.chat.notSent') : undefined;
	});
	const about = $derived(
		editing
			? {
					icon: 'edit' as const,
					title: t('voice.chat.editing'),
					text: editing.text,
					cancel: t('voice.chat.stopEditing')
				}
			: replyTo
				? {
						icon: 'reply' as const,
						title: t('voice.chat.replyingTo', { name: nameOf(replyTo.from) }),
						text: replyTo.text,
						cancel: t('voice.chat.stopReplying')
					}
				: undefined
	);

	// Another chat starts with an empty field.
	$effect(() => {
		void chat.id;
		untrack(() => {
			text = '';
			replyTo = undefined;
			editing = undefined;
			selected = undefined;
		});
	});
	// The newest line in view as lines come in, and the chat read up to it.
	$effect(() => {
		const last = chat.lines.at(-1);
		if (!last) return;
		untrack(() => {
			call.markRead(chat.id, last.at);
			requestAnimationFrame(() => list?.scrollTo({ top: list.scrollHeight }));
		});
	});

	function send(): void {
		const words = text.trim();
		const asks = consultable && consult && !editing;
		if (!words && !asks) return;
		if (editing) call.edit(editing.id, words);
		else if (chat.kind === 'room') call.say(words, replyTo?.id);
		else if (chat.kind === 'spectators') call.sayToSpectators(words, replyTo?.id);
		else call.message(chat.id, words, replyTo?.id, asks);
		cancel();
	}
	function cancel(): void {
		text = '';
		consult = false;
		replyTo = undefined;
		editing = undefined;
	}
	function mine(line: ChatLine): Reaction[] {
		return REACTIONS.filter((emoji) => !!call.you && line.reactions?.[emoji]?.includes(call.you));
	}
	function actions(line: ChatLine): void {
		if (wide) {
			selected = selected === line.id ? undefined : line.id;
			return;
		}
		actionsFor = line;
		actionsOpen = true;
	}
	function reply(line: ChatLine): void {
		editing = undefined;
		replyTo = line;
		actionsOpen = false;
	}
	function edit(line: ChatLine): void {
		replyTo = undefined;
		editing = line;
		text = line.text;
		actionsOpen = false;
	}
	function history(line: ChatLine): void {
		actionsOpen = false;
		historyFor = line;
		historyOpen = true;
	}
	/** To the site's admins, with the words quoted: chat is stored nowhere (Trevor, 2026-12-22). */
	function report(line: ChatLine): void {
		actionsOpen = false;
		reportDialog.show({
			kind: 'removal',
			title: t('reports.about.message', { name: nameOf(line.from) }),
			body: t('reports.about.messageText', { text: line.text }),
			...(call.code ? { details: t('reports.about.room', { code: call.code }) } : {})
		});
	}
	function react(line: ChatLine, emoji: Reaction, on: boolean): void {
		call.react(line.id, emoji, on);
		actionsOpen = false;
		reactOpen = false;
	}
	/** Goes to the line a reply answers ("clicking a replied to message to go to the original"). */
	function toOriginal(id: string): void {
		const line = document.getElementById(`chat-line-${id}`);
		if (!line) return;
		line.scrollIntoView({ block: 'center' });
		found = id;
		setTimeout(() => {
			if (found === id) found = undefined;
		}, 1500);
	}
	const time = (at: number) => intl.date(at, { hour: 'numeric', minute: '2-digit' });
</script>

<section class="thread" aria-label={chat.title} data-testid="chat-thread" data-chat={chat.id}>
	<header class="head">
		{#if switcher}
			{@const { chats, onOpen } = switcher}
			<Menu
				label={t('voice.chat.switch', { name: chat.title })}
				items={[
					{ value: '', label: t('voice.chat.back'), icon: 'messages', onSelect: () => onOpen() },
					...chats
						.filter((other) => other.id !== chat.id)
						.map((other) => ({
							value: other.id,
							label: other.unread
								? t('voice.chat.withUnread', { name: other.title, count: other.unread })
								: other.title,
							onSelect: () => onOpen(other.id)
						}))
				]}
				triggerAttrs={{ 'data-testid': 'chat-switch', class: 'switch' }}
			>
				{#snippet trigger()}{@render heading()}<Icon name="expand" />{/snippet}
			</Menu>
		{:else}
			{@render heading()}
		{/if}
	</header>
	<ol class="lines" bind:this={list} data-testid="chat-lines">
		{#each chat.lines as line, i (line.id)}
			{#if line.report && call.desk?.judge}
				{@const pictureReport = line.report}
				<ChatReport
					name={nameOf(line.from)}
					src={call.desk.pictureUrl?.(pictureReport.picture)}
					count={pictureReport.count}
					onJudge={(allow) => call.desk?.judge?.(pictureReport.picture, allow)}
				/>
			{:else}<ChatBubble
					{line}
					first={i === 0 || chat.lines[i - 1].from !== line.from}
					you={call.you}
					people={named}
					{nameOf}
					picture={call.pictures[line.from]}
					quoted={line.replyTo ? byId.get(line.replyTo) : undefined}
					{wide}
					marked={line.id === found ||
						line.id === selected ||
						(actionsOpen && line.id === actionsFor?.id)}
					canReply={chat.canSend}
					onActions={actions}
					onReact={(l, anchor) => {
						reactFor = l;
						reactAnchor = anchor;
						reactOpen = true;
					}}
					onToggle={(l, emoji, on) => call.react(l.id, emoji, on)}
					onReply={reply}
					onEdit={edit}
					onHistory={history}
					onReport={report}
					onQuote={toOriginal}
				/>{/if}
		{:else}
			<NoneState as="li" />
		{/each}
	</ol>
	<ChatComposer
		bind:value={text}
		to={chat.title}
		canSend={chat.canSend}
		{people}
		{about}
		{problem}
		editing={!!editing}
		bind:consult
		{consultable}
		onSend={send}
		onCancel={cancel}
	/>
</section>

{#if !wide && actionsFor}
	{@const line = actionsFor}
	<BottomSheet
		bind:open={actionsOpen}
		title={line.from === call.you
			? t('voice.chat.ownLine', { time: time(line.at) })
			: t('voice.chat.line', { name: nameOf(line.from), time: time(line.at) })}
		description={line.text}
	>
		<div class="actions" data-testid="chat-line-actions">
			<ReactionRow mine={mine(line)} onPick={(emoji, on) => react(line, emoji, on)} />
			{#if chat.canSend}
				<Button icon="reply" align="start" onclick={() => reply(line)}
					>{t('voice.chat.reply')}</Button
				>
			{/if}
			{#if line.from === call.you}
				<Button icon="edit" align="start" onclick={() => edit(line)}>{t('voice.chat.edit')}</Button>
			{/if}
			<Button
				icon="edit"
				align="start"
				disabled={!line.history?.length}
				onclick={() => history(line)}>{t('voice.chat.history')}</Button
			>
			{#if line.from !== call.you}
				<Button icon="report" align="start" onclick={() => report(line)}
					>{t('reports.content')}</Button
				>
			{/if}
		</div>
	</BottomSheet>
{/if}

{#if wide && reactFor}
	{@const line = reactFor}
	<Popover bind:open={reactOpen} title={t('voice.chat.react')} anchor={reactAnchor}>
		<ReactionRow mine={mine(line)} onPick={(emoji, on) => react(line, emoji, on)} />
	</Popover>
{/if}

{#if historyFor}
	{#if wide}
		<Dialog bind:open={historyOpen} title={t('voice.chat.history')}>
			<ChatHistory line={byId.get(historyFor.id) ?? historyFor} />
		</Dialog>
	{:else}
		<BottomSheet bind:open={historyOpen} title={t('voice.chat.history')}>
			<ChatHistory line={byId.get(historyFor.id) ?? historyFor} />
		</BottomSheet>
	{/if}
{/if}

{#snippet heading()}
	<ChatFace
		name={chat.title}
		picture={chat.with ? call.pictures[chat.with] : undefined}
		group={chat.kind !== 'private'}
	/>
	<span class="title">
		<span class="name">{chat.title}</span>
		<span class="who">{chat.subtitle}</span>
	</span>
{/snippet}

<style>
	.thread {
		display: grid;
		grid-template-rows: auto 1fr auto;
		min-block-size: 0;
		block-size: 100%;
	}
	.head {
		display: flex;
		gap: var(--space-2);
		align-items: center;
		padding: var(--space-2) var(--space-3);
		border-block-end: 1px solid var(--border);
	}
	.head :global(.switch) {
		gap: var(--space-2);
		block-size: auto;
		max-inline-size: 100%;
		padding-inline-end: var(--space-2);
		border-radius: var(--radius-md);
		text-align: start;
	}
	.title {
		display: grid;
		min-inline-size: 0;
	}
	.name {
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.who {
		color: var(--on-surface-muted);
		font-size: 0.85em;
	}
	.lines {
		list-style: none;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding: var(--space-4) var(--space-3) var(--space-3);
		overflow: auto;
		min-block-size: 0;
	}
	.actions {
		display: grid;
		gap: var(--space-2);
	}
</style>
