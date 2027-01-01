<script lang="ts" module>
	export interface KeptChat {
		/** Each person, for their avatar. */
		profileOf: (id: string) => RowPerson | null;
		/** Fetches the lines before the first; none when there are no more. */
		earlier?: () => Promise<void>;
		mayDelete: (line: ChatLine) => boolean;
		onDelete: (line: ChatLine) => void;
		/** Blocks who wrote it; asks first. */
		onBlock: (line: ChatLine) => void;
		/** What the + beside the field sends: a script, a game invite or a Workshop item. */
		attach: MenuEntry[];
		/** Goes where a card leads. */
		onCard: (line: ChatLine) => void;
		/** A card that leads nowhere now, or for this device: an old invite, or its own. */
		cardOver: (line: ChatLine) => boolean;
		/** The line, for the admins to delete, in a report of it. */
		refOf: (line: ChatLine) => MessageRef;
		/** Opens the thread on a line; none where lines have no threads. */
		onThread?: (line: ChatLine) => void;
		/** A line that isn't a message (`ChatLine.event`). */
		event?: Snippet<[ChatLine]>;
	}
</script>

<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import type { RowPerson } from '#lib/core/protocol/friends/friends-protocol.ts';
	import { tick, untrack, type Snippet } from 'svelte';
	import { replyCount, type ChatLine } from '#lib/core/sync/chat-lines.ts';
	import type { Mentionable } from '#lib/core/sync/chat-mentions.ts';
	import { REACTIONS, type Reaction } from '#lib/core/sync/room-chat.ts';
	import { isStoryteller, STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import type { MessageRef } from '#lib/core/protocol/reports/reports-protocol.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { SvelteSet } from 'svelte/reactivity';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import type { MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import ChatBubble from './ChatBubble.svelte';
	import ChatComposer from './ChatComposer.svelte';
	import ChatReport from './ChatReport.svelte';
	import ChatHead, { type ChatBack } from './ChatHead.svelte';
	import ChatEventRow from './ChatEventRow.svelte';
	import ChatHistory from './ChatHistory.svelte';
	import {
		chatIcon,
		chatTime,
		happenedWords,
		lineWords,
		speakerName,
		type ChatHost,
		type Conversation
	} from './conversations.ts';
	import PinnedLines from './PinnedLines.svelte';
	import ReactionRow from './ReactionRow.svelte';
	import TypingBubble from './TypingBubble.svelte';

	/**
	 * One chat (Trevor picked "A: list of chats, then one chat", 2026-12-17): its lines, grouped
	 * by who said them, yours on the right, and where to type. Replying, reacting, editing your
	 * own lines and each line's edit history are here; the room passes them to the same people
	 * as the line (room-chat.ts).
	 */
	interface Props {
		call: ChatHost;
		chat: Conversation;
		wide: boolean;
		/** The way back to the list, where it isn't beside the chat (ChatHead). */
		back?: ChatBack;
		/** A button at the end of its head, such as Chat details. */
		end?: Snippet;
		/** Asks the Storyteller for a private talk in the call, in place of asking in a message. */
		talk?: Snippet;
		/** What an account's chat has and a game's hasn't: its lines are kept (features/messages). */
		kept?: KeptChat;
	}
	let { call, chat, wide, back, end, talk, kept }: Props = $props();

	/** Who this device is in this chat: each player has one with all the Storytellers together. */
	const you = $derived(chat.kind === 'private' && isStoryteller(call.you) ? STORYTELLER : call.you);
	let text = $state('');
	/**
	 * A player asks the Storyteller for a word in private (Trevor, 2026-10-27: "add a checkmark
	 * to request a storyteller consult"): in the Storyteller chat, from a player's side.
	 */
	let consult = $state(false);
	const consultable = $derived(
		chat.kind === 'private' && chat.id === STORYTELLER && !isStoryteller(call.you) && !!call.desk
	);
	/** The Storyteller's own saved replies, in each private chat of their game (plan M233). */
	const saved = $derived(!kept && chat.kind === 'private' && isStoryteller(call.you));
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
	let pinsOpen = $state(false);
	/** Covered lines whose words were asked for. */
	const uncovered = new SvelteSet<string>();
	const lines = $derived(
		uncovered.size
			? chat.lines.map((line) =>
					line.covered && uncovered.has(line.id) ? { ...line, covered: undefined } : line
				)
			: chat.lines
	);
	/**
	 * A slow game's chat holds weeks of lines: the newest are drawn, and Earlier messages adds more.
	 * An account's fetches its own (`kept.earlier`).
	 */
	const PAGE = 200;
	let drawn = $state(PAGE);
	const hidden = $derived(kept ? 0 : Math.max(0, lines.length - drawn));
	const visible = $derived(hidden ? lines.slice(hidden) : lines);
	const hasEarlier = $derived(kept ? !!kept.earlier : hidden > 0);
	/** The newest first: most likely the one looked for. */
	const pins = $derived([...(chat.pins ?? lines.filter((line) => line.pinned))].reverse());
	/** The line a reply's quote just went to, marked for a moment. */
	let found = $state<string>();
	let foundTimer: ReturnType<typeof setTimeout> | undefined;
	let list = $state<HTMLOListElement>();

	const nameOf = (id: string) => speakerName(call, id);
	const colourOf = (id: string) => call.colours?.[id];
	const people = $derived<Mentionable[]>(chat.people.map((id) => ({ id, name: nameOf(id) })));
	/** Whose side it is read from: yours, or that of the player you follow. */
	const reader = $derived(chat.readAs ?? you);
	const readOnly = $derived(chat.readAs !== undefined);
	/** Everyone a line here may mention, you too, so a mention of you is marked. */
	const named = $derived<Mentionable[]>(
		reader ? [...people, { id: reader, name: nameOf(reader) }] : people
	);
	const isBlocked = (line: ChatLine) => !!call.blocks?.people.has(line.from);
	const byId = $derived(new Map(lines.map((line) => [line.id, line])));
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
						text: lineWords(replyTo),
						cancel: t('voice.chat.stopReplying')
					}
				: undefined
	);

	// Another chat starts with an empty field. `chat` is a new object at every room update, so only
	// its id counts: a line or a player coming in never clears what is being typed.
	const chatId = $derived(chat.id);
	$effect(() => {
		void chatId;
		untrack(() => {
			text = '';
			replyTo = undefined;
			editing = undefined;
			selected = undefined;
			pinsOpen = false;
			drawn = PAGE;
		});
	});
	// The newest line in view as lines come in, and the chat read up to it. Only a new line moves
	// the view: a reaction, or earlier lines, leaves it where it is.
	// A chat behind another tab, or in a closed sidebar, is kept but has no height: not read.
	let height = $state(0);
	const showing = $derived(height > 0);
	const newest = $derived(chat.lines.at(-1)?.id);
	$effect(() => {
		void chatId;
		if (newest === undefined || !showing) return;
		untrack(() => {
			call.markRead(chat.id, chat.lines.at(-1)!.at);
			requestAnimationFrame(() => list?.scrollTo({ top: list.scrollHeight }));
		});
	});

	// The others see that you type, not what (core/sync/chat-typing.ts): not while you change an
	// earlier line, and no longer once you empty the field or leave the chat.
	$effect(() => {
		const words = editing || !chat.canSend ? '' : text;
		untrack(() => call.typists.typed(chat.id, words));
	});
	$effect(() => {
		const left = chatId;
		return () => call.typists.stopped(left);
	});
	const typing = $derived(call.typists.in(chatId).filter((id) => !call.blocks?.people.has(id)));
	/** Whether the end of the chat is in view, so what comes there is followed. */
	const nearEnd = (box: HTMLElement) =>
		box.scrollHeight - box.scrollTop - box.clientHeight < box.clientHeight * 0.1;
	let followed = true;
	$effect.pre(() => {
		void typing;
		followed = untrack(() => !list || nearEnd(list));
	});
	$effect(() => {
		if (typing.length && followed) list?.scrollTo({ top: list.scrollHeight });
	});

	/**
	 * A chat at its newest line stays there as its room changes: the on-screen keyboard opening
	 * takes half of it, which left the lines just written under it (Trevor, 2026-12-23).
	 */
	function keepEnd(box: HTMLOListElement): () => void {
		let atEnd = true;
		let height = box.clientHeight;
		const look = () => {
			// A scroll told only once the room has changed: where it was before that counts.
			if (box.clientHeight !== height) return;
			atEnd = nearEnd(box);
		};
		const resized = new ResizeObserver(() => {
			height = box.clientHeight;
			if (atEnd) box.scrollTop = box.scrollHeight;
		});
		box.addEventListener('scroll', look, { passive: true });
		resized.observe(box);
		return () => {
			box.removeEventListener('scroll', look);
			resized.disconnect();
		};
	}

	function send(): void {
		const words = text.trim();
		const asks = consultable && !talk && consult && !editing;
		if (!words && !asks) return;
		call.typists.sent();
		if (editing) call.edit(editing.id, words);
		else {
			const sent =
				chat.kind === 'room'
					? call.say(words, replyTo?.id)
					: chat.kind === 'spectators'
						? call.sayToSpectators(words, replyTo?.id)
						: call.message(chat.id, words, replyTo?.id, asks);
			const from = chat.id;
			void Promise.resolve(sent).then((went) => {
				if (went === false && chat.id === from && !text) text = words;
			});
		}
		cancel();
	}
	let loadingEarlier = $state(false);
	/** The lines before the first, with the view kept on the line it was on. */
	async function earlier(): Promise<void> {
		if (!list || !hasEarlier) return;
		loadingEarlier = true;
		const below = list.scrollHeight - list.scrollTop;
		if (kept) await kept.earlier?.();
		else drawn += PAGE;
		loadingEarlier = false;
		await tick();
		list.scrollTop = list.scrollHeight - below;
	}
	/** In a game's chat, the own line about to be deleted for everyone. */
	let deleting = $state<ChatLine>();
	let confirmDelete = $state(false);
	const mayDelete = (line: ChatLine) =>
		kept ? kept.mayDelete(line) : !!call.keepsChat && line.from === you;
	function remove(line: ChatLine): void {
		actionsOpen = false;
		if (kept) return kept.onDelete(line);
		deleting = line;
		confirmDelete = true;
	}
	/** What several Storytellers write as one is nobody's to block: each is, by their own lines. */
	const mayBlock = (line: ChatLine) =>
		!!kept || (!!call.blocks && (isBlocked(line) || line.to === undefined || !call.desk?.several));
	function block(line: ChatLine): void {
		actionsOpen = false;
		if (kept) kept.onBlock(line);
		else if (isBlocked(line)) void setBlock(line.from, false);
		else {
			blocking = line.from;
			confirmBlock = true;
		}
	}
	/** In a game's chat, whose name and words the person asked about. */
	let blocking = $state<string>();
	let confirmBlock = $state(false);
	async function setBlock(speaker: string, on: boolean): Promise<void> {
		try {
			await call.blocks?.set(speaker, on);
		} catch (e) {
			toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
		}
	}
	function cover(line: ChatLine): void {
		if (!uncovered.delete(line.id)) uncovered.add(line.id);
	}
	function cancel(): void {
		text = '';
		consult = false;
		replyTo = undefined;
		editing = undefined;
	}
	function mine(line: ChatLine): Reaction[] {
		return REACTIONS.filter((emoji) => !!reader && line.reactions?.[emoji]?.includes(reader));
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
	/** To the site's admins, with the words quoted: they can't read any chat (Trevor, 2026-12-22). */
	function report(line: ChatLine): void {
		actionsOpen = false;
		reportDialog.show({
			kind: 'removal',
			title: t('reports.about.message', { name: nameOf(line.from) }),
			body: t('reports.about.messageText', { text: lineWords({ ...line, covered: undefined }) }),
			...(kept
				? { message: kept.refOf(line) }
				: call.code
					? {
							details: t('reports.about.room', { code: call.code }),
							about: { kind: 'game', id: call.code, person: line.from, line: line.id }
						}
					: {})
		});
	}
	function react(line: ChatLine, emoji: Reaction, on: boolean): void {
		call.react(line.id, emoji, on);
		actionsOpen = false;
		reactOpen = false;
	}
	function pin(line: ChatLine): void {
		actionsOpen = false;
		call.pinLine(line.id, !line.pinned);
	}
	/** Goes to a pinned line, fetching the lines between when it is an old one. */
	async function toPinned(line: ChatLine): Promise<void> {
		pinsOpen = false;
		const from = chat.id;
		while (!visible.some((l) => l.id === line.id) && hasEarlier) {
			const first = visible[0]?.id;
			await earlier();
			if (chat.id !== from || visible[0]?.id === first) return;
		}
		await tick();
		toOriginal(line.id);
	}
	/** Goes to the line a reply answers ("clicking a replied to message to go to the original"). */
	function toOriginal(id: string): void {
		const line = list?.ownerDocument.getElementById(`chat-line-${id}`);
		if (!line) return;
		line.scrollIntoView({ block: 'center' });
		found = id;
		// Going there again starts its moment again.
		clearTimeout(foundTimer);
		foundTimer = setTimeout(() => (found = undefined), 1500);
	}
</script>

<section class="thread" aria-label={chat.title} data-testid="chat-thread" data-chat={chat.id}>
	<ChatHead
		title={chat.title}
		colour={chat.colour}
		subtitle={chat.subtitle}
		picture={chat.with ? call.pictures[chat.with] : undefined}
		group={chat.kind !== 'private'}
		icon={chatIcon(chat)}
		{back}
		profiles={chat.profiles}
		end={tools}
	/>
	<ol
		class="lines"
		class:started={chat.lines.length || typing.length}
		bind:this={list}
		bind:clientHeight={height}
		data-testid="chat-lines"
		{@attach keepEnd}
		{@attach moreGlow}
	>
		{#if hasEarlier}
			<li class="earlier">
				<Button variant="quiet" disabled={loadingEarlier} onclick={() => void earlier()}
					>{t('voice.chat.earlier')}</Button
				>
			</li>
		{/if}
		{#each visible as line, i (line.id)}
			{#if line.event}
				{#if kept}{@render kept.event?.(line)}{:else}<ChatEventRow
						words={happenedWords(call, line)}
						at={line.at}
					/>{/if}
			{:else if line.report && call.desk?.judge}
				{@const pictureReport = line.report}
				<ChatReport
					name={nameOf(line.from)}
					reported={pictureReport.picture}
					src={call.desk.pictureUrl?.(pictureReport.picture)}
					count={pictureReport.count}
					onJudge={(allow) => call.desk?.judge?.(pictureReport.picture, allow)}
				/>
			{:else}<ChatBubble
					{line}
					first={i === 0 || visible[i - 1].from !== line.from || !!visible[i - 1].event}
					you={reader}
					{readOnly}
					people={named}
					{nameOf}
					{colourOf}
					picture={call.pictures[line.from]}
					profile={kept?.profileOf(line.from)}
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
					onThread={kept?.onThread}
					onPin={pin}
					onEdit={edit}
					onHistory={history}
					onReport={report}
					blocked={isBlocked(line)}
					onCover={cover}
					onBlock={mayBlock(line) ? block : undefined}
					onDelete={mayDelete(line) ? remove : undefined}
					onQuote={toOriginal}
					onCard={kept?.onCard}
					cardOver={kept?.cardOver(line)}
				/>{/if}
		{:else}
			{#if !typing.length}
				<NoneState as="li" icon="messages" text={t('none.messages')} fill />
			{/if}
		{/each}
		{#if typing.length}
			<TypingBubble
				names={typing.map(nameOf)}
				picture={call.pictures[typing[0]]}
				profile={kept?.profileOf(typing[0])}
			/>
		{/if}
	</ol>
	<ChatComposer
		bind:value={text}
		to={chat.title}
		canSend={chat.canSend}
		closed={chat.closed}
		{people}
		{about}
		{problem}
		editing={!!editing}
		attach={kept?.attach}
		bind:consult
		{consultable}
		{talk}
		{saved}
		onSend={send}
		onCancel={cancel}
	/>
</section>

{#if !wide && actionsFor}
	{@const line = byId.get(actionsFor.id) ?? actionsFor}
	<BottomSheet
		bind:open={actionsOpen}
		title={line.from === reader
			? t('voice.chat.ownLine', { time: chatTime(line.at) })
			: t('voice.chat.line', { name: nameOf(line.from), time: chatTime(line.at) })}
		description={lineWords(line)}
	>
		<div class="actions" data-testid="chat-line-actions">
			{#if !readOnly}<ReactionRow
					mine={mine(line)}
					onPick={(emoji, on) => react(line, emoji, on)}
				/>{/if}
			{#if chat.canSend}
				<Button icon="reply" align="start" onclick={() => reply(line)}
					>{t('voice.chat.reply')}</Button
				>
			{/if}
			{#if kept?.onThread}
				<Button
					icon="reply"
					align="start"
					disabled={!chat.canSend && !replyCount(line)}
					onclick={() => {
						actionsOpen = false;
						kept.onThread?.(line);
					}}>{t('voice.chat.inThread')}</Button
				>
			{/if}
			<Button
				icon={line.pinned ? 'unpinFace' : 'pinFace'}
				align="start"
				disabled={!chat.canSend}
				onclick={() => pin(line)}>{t(line.pinned ? 'voice.chat.unpin' : 'voice.chat.pin')}</Button
			>
			{#if line.from === reader && !line.card && !readOnly}
				<Button icon="edit" align="start" onclick={() => edit(line)}>{t('voice.chat.edit')}</Button>
			{/if}
			<Button
				icon="edit"
				align="start"
				disabled={!line.history?.length || line.covered}
				onclick={() => history(line)}>{t('voice.chat.history')}</Button
			>
			{#if line.from !== reader || readOnly}
				<Button icon="report" align="start" onclick={() => report(line)}
					>{t('reports.content')}</Button
				>
				{#if mayBlock(line)}
					<Button icon="block" align="start" onclick={() => block(line)}
						>{t(isBlocked(line) ? 'friends.unblock' : 'friends.block')}</Button
					>
				{/if}
			{/if}
			{#if mayDelete(line)}
				<DeleteButton label={t('voice.chat.delete')} onclick={() => remove(line)} />
			{/if}
		</div>
	</BottomSheet>
{/if}

{#if !kept}
	<ConfirmDialog
		bind:open={confirmDelete}
		danger
		title={t('messages.delete.title')}
		description={t('messages.delete.text')}
		onConfirm={() => {
			if (deleting) call.remove?.(deleting.id);
		}}
	/>
	<ConfirmDialog
		bind:open={confirmBlock}
		danger
		title={t('friends.confirmBlock.title', { name: nameOf(blocking ?? '') })}
		description={t(
			account.status === 'signed-in' ? 'voice.chat.block.account' : 'voice.chat.block.text'
		)}
		onConfirm={() => {
			if (blocking) void setBlock(blocking, true);
		}}
	/>
{/if}

{#snippet tools()}
	{#if back}
		<IconButton
			icon="pinFace"
			label={t('voice.chat.pins')}
			disabled={!pins.length}
			data-testid="chat-pins"
			onclick={() => (pinsOpen = true)}
		/>
	{:else}
		<Button
			variant="quiet"
			icon="pinFace"
			aria-label={t('voice.chat.pins')}
			disabled={!pins.length}
			data-testid="chat-pins"
			onclick={() => (pinsOpen = true)}><CountBadge count={pins.length} /></Button
		>
	{/if}
	{@render end?.()}
{/snippet}

{#snippet pinned()}
	<PinnedLines
		lines={pins}
		{nameOf}
		{colourOf}
		pictures={call.pictures}
		profileOf={kept?.profileOf}
		canUnpin={chat.canSend}
		onGo={(line) => void toPinned(line)}
		onUnpin={(line) => call.pinLine(line.id, false)}
	/>
{/snippet}
{#if wide}
	<Dialog bind:open={pinsOpen} title={t('voice.chat.pins')}>{@render pinned()}</Dialog>
{:else}
	<BottomSheet bind:open={pinsOpen} title={t('voice.chat.pins')}>{@render pinned()}</BottomSheet>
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

<style>
	.thread {
		/* Its height, for what gives way in a short one (SavedReplies). */
		container: chat-thread / size;
		display: grid;
		grid-template-rows: auto 1fr auto;
		min-block-size: 0;
		block-size: 100%;
	}
	.lines {
		container: chat-lines / inline-size;
		list-style: none;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		/* Above the first line, the room its tools take in a narrow chat (ChatBubble). */
		padding: 2.5rem var(--space-3) var(--space-2);
		overflow: auto;
		min-block-size: 0;
	}
	/* A phone on its side: the field and what is over it come first. */
	@container chat-thread (block-size < 14rem) {
		.lines {
			padding-block-start: 0;
		}
	}
	/* A short chat sits down by the field, where the next line goes. */
	.started > :global(:first-child) {
		margin-block-start: auto;
	}
	.earlier {
		align-self: center;
	}
	.actions {
		display: grid;
		gap: var(--space-2);
	}
</style>
