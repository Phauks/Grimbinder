<script lang="ts">
	import { replyCount, type ChatCard, type ChatLine } from '#lib/core/sync/chat-lines.ts';
	import { mentions, textRuns, type Mentionable } from '#lib/core/sync/chat-mentions.ts';
	import { REACTIONS, type Reaction } from '#lib/core/sync/room-chat.ts';
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import { hold } from '#lib/ui/hold.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import type { RowPerson } from '#lib/core/protocol/friends/friends-protocol.ts';
	import NameText from '#lib/ui/primitives/NameText.svelte';
	import ChatFace from './ChatFace.svelte';
	import { chatTime, lineWords } from './conversations.ts';

	/**
	 * One chat line (Trevor, 2026-12-17: "allow responding and reacting to individual lines, as
	 * well as editing previously submitted messages, and seeing a history"): its words with
	 * @mentions marked, the line it answers (a tap goes there: "clicking a replied to message to
	 * go to the original"), its reactions and Edited. Where there is room, hovering it shows
	 * React, Reply and More, as does tapping it (a tablet has no hover); on a phone, tapping or
	 * holding it opens those in a sheet.
	 */
	interface Props {
		line: ChatLine;
		/** The first of a run of lines from one person: their face and name show. */
		first: boolean;
		you?: string;
		people: readonly Mentionable[];
		nameOf: (id: string) => string;
		/** The colour they picked for their name. */
		colourOf: (id: string) => string | undefined;
		picture?: string;
		/** Who they are, for their avatar in an account's chat. */
		profile?: RowPerson | null;
		/** The line it answers, when this device has it. */
		quoted?: ChatLine;
		wide: boolean;
		/** Marked: its actions are open, or a reply quote just came here. */
		marked: boolean;
		canReply: boolean;
		/** Seen by someone following the player: nothing in it can be changed. */
		readOnly?: boolean;
		onActions: (line: ChatLine) => void;
		onReact: (line: ChatLine, anchor: HTMLElement) => void;
		onToggle: (line: ChatLine, emoji: Reaction, on: boolean) => void;
		onReply: (line: ChatLine) => void;
		/** Opens the thread on it, where lines have them. */
		onThread?: (line: ChatLine) => void;
		/** Pins it, or unpins it, for everyone in the chat. */
		onPin: (line: ChatLine) => void;
		onEdit: (line: ChatLine) => void;
		onHistory: (line: ChatLine) => void;
		onReport: (line: ChatLine) => void;
		/** Whoever wrote it is blocked, in a game's chat: `line.covered` until its words are asked for. */
		blocked?: boolean;
		/** Shows a covered line's words, or covers them again. */
		onCover?: (line: ChatLine) => void;
		/** Blocks who wrote it, or unblocks them. */
		onBlock?: (line: ChatLine) => void;
		/** Deletes the line for everyone, where this device may. */
		onDelete?: (line: ChatLine) => void;
		onQuote: (id: string) => void;
		/** Goes where a card leads. */
		onCard?: (line: ChatLine) => void;
		/** The card leads nowhere now. */
		cardOver?: boolean;
	}
	let {
		line,
		first,
		you,
		people,
		nameOf,
		colourOf,
		picture,
		profile,
		quoted,
		wide,
		marked,
		canReply,
		readOnly = false,
		onActions,
		onReact,
		onToggle,
		onReply,
		onThread,
		onPin,
		onEdit,
		onHistory,
		onReport,
		blocked = false,
		onCover,
		onBlock,
		onDelete,
		onQuote,
		onCard,
		cardOver = false
	}: Props = $props();

	const CARD_ICONS: Record<ChatCard, IconSlot> = {
		script: 'script',
		invite: 'join',
		workshop: 'publish'
	};

	const own = $derived(line.from === you);
	const storyteller = $derived(line.from === STORYTELLER);
	const runs = $derived(textRuns(line.text, people));
	const mentionsYou = $derived(!line.covered && !own && !!you && mentions(line.text, people, you));
	const time = $derived(chatTime(line.at));
	/** Changed, with the old words to see, or without where none are kept. */
	const edited = $derived(!line.covered && (line.history?.length ?? 0) > 0);
	const changed = $derived(!line.covered && !edited && !!line.edited);
	const reactions = $derived(
		REACTIONS.flatMap((emoji) => {
			const who = line.reactions?.[emoji] ?? [];
			return who.length ? [{ emoji, who, mine: !!you && who.includes(you) }] : [];
		})
	);
	const label = $derived(
		own
			? t('voice.chat.ownLine', { time })
			: t('voice.chat.line', { name: nameOf(line.from), time })
	);
	const replies = $derived(replyCount(line));
	const more = $derived([
		...(onThread
			? [
					{
						value: 'thread',
						label: t('voice.chat.inThread'),
						icon: 'reply' as const,
						disabled: !canReply && !replies,
						onSelect: () => onThread(line)
					}
				]
			: []),
		{
			value: 'pin',
			label: t(line.pinned ? 'voice.chat.unpin' : 'voice.chat.pin'),
			icon: line.pinned ? ('unpinFace' as const) : ('pinFace' as const),
			disabled: !canReply,
			onSelect: () => onPin(line)
		},
		...(own && !line.card && !readOnly
			? [
					{
						value: 'edit',
						label: t('voice.chat.edit'),
						icon: 'edit' as const,
						onSelect: () => onEdit(line)
					}
				]
			: []),
		{
			value: 'history',
			label: t('voice.chat.history'),
			icon: 'edit' as const,
			disabled: !edited,
			onSelect: () => onHistory(line)
		},
		...(own && !readOnly
			? []
			: [
					{
						value: 'report',
						label: t('reports.content'),
						icon: 'report' as const,
						onSelect: () => onReport(line)
					},
					...(onBlock
						? [
								{
									value: 'block',
									label: t(blocked ? 'friends.unblock' : 'friends.block'),
									icon: 'block' as const,
									onSelect: () => onBlock(line)
								}
							]
						: [])
				]),
		...(onDelete
			? [
					{
						value: 'delete',
						label: t('voice.chat.delete'),
						icon: 'remove' as const,
						onSelect: () => onDelete(line)
					}
				]
			: [])
	]);
</script>

<li
	class="line"
	class:own
	class:first
	class:marked
	class:mentions-you={mentionsYou}
	id="chat-line-{line.id}"
	data-testid="chat-line"
	data-line={line.id}
>
	{#if !own}
		<span class="gutter">
			{#if first}<ChatFace
					name={nameOf(line.from)}
					{picture}
					profiles={profile === undefined ? undefined : [profile]}
					size="small"
				/>{/if}
		</span>
	{/if}
	<div class="body">
		{#if first && !own}<span class="who" class:storyteller
				><NameText name={nameOf(line.from)} colour={colourOf(line.from)} /></span
			>{/if}
		<!-- A tap or hold opens the line's actions: a phone's sheet, or its tools where there is room. -->
		<div
			class="bubble"
			class:storyteller
			role="button"
			tabindex="0"
			aria-label={label}
			aria-haspopup={wide ? undefined : 'dialog'}
			{@attach hold(() => onActions(line))}
			onclick={() => onActions(line)}
			onkeydown={(event) => {
				if (event.key === 'Enter' || event.key === ' ') {
					event.preventDefault();
					onActions(line);
				}
			}}
		>
			{#if line.covered}<span class="covered" data-testid="chat-covered"
					>{t('voice.chat.covered')}</span
				>{:else}{@render words()}{/if}
		</div>
		<span class="foot">
			<span class="muted">{time}</span>
			{#if line.pinned}<span class="pinned" data-testid="chat-pinned"
					><Icon name="pinFace" label={t('voice.chat.pinned')} /></span
				>{/if}
			{#if blocked}
				<button
					class="edited"
					type="button"
					aria-pressed={!line.covered}
					data-testid="chat-uncover"
					onclick={() => onCover?.(line)}
					>{t(line.covered ? 'voice.chat.uncover' : 'voice.chat.cover')}</button
				>
			{/if}
			{#if edited}
				<button
					class="edited"
					type="button"
					data-testid="chat-edited"
					onclick={() => onHistory(line)}>{t('voice.chat.edited')}</button
				>
			{/if}
			{#if changed}<span class="muted" data-testid="chat-changed">{t('voice.chat.edited')}</span
				>{/if}
			{#if mentionsYou}<span class="muted">{t('voice.chat.mentionsYou')}</span>{/if}
			{#if line.consult}<span class="consult" data-testid="chat-consult"
					>{t('room.inbox.consult')}</span
				>{/if}
			{#if onThread && replies}
				<button
					class="reaction"
					type="button"
					data-testid="chat-replies"
					onclick={() => onThread(line)}
					><Icon name="reply" />{t('voice.chat.replies', { count: replies })}</button
				>
			{/if}
			{#each reactions as { emoji, who, mine } (emoji)}
				<button
					class="reaction"
					class:mine
					type="button"
					aria-pressed={mine}
					title={t('voice.chat.reacted', { emoji, names: intl.list(who.map(nameOf)) })}
					disabled={readOnly}
					data-testid="chat-reaction"
					onclick={() => onToggle(line, emoji, !mine)}
					><span aria-hidden="true">{emoji}</span><CountBadge count={who.length} plain /></button
				>
			{/each}
		</span>
	</div>
	{#if wide}
		<span class="tools">
			<IconButton
				icon="react"
				label={t('voice.chat.react')}
				disabled={readOnly}
				onclick={(event) => onReact(line, event.currentTarget)}
			/>
			{#if canReply}
				<IconButton icon="reply" label={t('voice.chat.reply')} onclick={() => onReply(line)} />
			{/if}
			<Menu label={t('voice.chat.more')} items={more} />
		</span>
	{/if}
</li>

{#snippet words()}
	{#if line.replyTo}
		<button
			class="quote"
			type="button"
			disabled={!quoted}
			aria-label={quoted ? t('voice.chat.toOriginal', { name: nameOf(quoted.from) }) : undefined}
			data-testid="chat-quote"
			onclick={(event) => {
				event.stopPropagation();
				if (line.replyTo) onQuote(line.replyTo);
			}}
		>
			{#if quoted}
				<span class="quote-who"
					><NameText name={nameOf(quoted.from)} colour={colourOf(quoted.from)} /></span
				>
				<span class="quote-text">{lineWords(quoted)}</span>
			{/if}
		</button>
	{/if}
	{#if line.card}{@render card(line.card)}{:else}<span class="text" data-testid="chat-line-text"
			>{#each runs as run, i (i)}{#if 'mention' in run}<span
						class="mention"
						class:you={run.mention === you}>{run.text}</span
					>{:else}{run.text}{/if}{/each}</span
		>{/if}
{/snippet}

{#snippet card(kind: ChatCard)}
	<span class="card" data-testid="chat-card">
		<span class="card-icon"><Icon name={CARD_ICONS[kind]} /></span>
		<span class="card-words">
			<span class="card-title">{line.text}</span>
			<span class="muted">{t(`voice.chat.card.${kind}`)}</span>
		</span>
		<Button
			variant={cardOver ? 'quiet' : 'accent'}
			disabled={cardOver || !onCard}
			onclick={(event) => {
				event.stopPropagation();
				onCard?.(line);
			}}>{t(kind === 'invite' ? 'voice.chat.card.join' : 'voice.chat.card.open')}</Button
		>
	</span>
{/snippet}

<style>
	.line {
		display: flex;
		gap: var(--space-2);
		align-items: flex-end;
		position: relative;
		max-inline-size: 85%;
	}
	.line.first {
		margin-block-start: var(--space-2);
	}
	.line.own {
		align-self: flex-end;
		flex-direction: row-reverse;
	}
	.line.marked .bubble {
		outline: 0.12rem solid var(--heading);
	}
	.line.mentions-you .bubble {
		box-shadow: inset 0.2rem 0 0 var(--accent);
	}
	.covered {
		color: var(--on-surface-muted);
	}
	.gutter {
		inline-size: 2rem;
		flex: none;
		align-self: flex-start;
	}
	.body {
		display: grid;
		gap: 0.15rem;
		min-inline-size: 0;
	}
	.own .body {
		justify-items: end;
	}
	.who {
		font-size: 0.8em;
		font-weight: 600;
		color: var(--on-surface-muted);
	}
	.who.storyteller {
		color: var(--heading);
	}
	.bubble {
		display: grid;
		gap: 0.3rem;
		padding: 0.5rem 0.75rem;
		border-radius: 1rem 1rem 1rem 0.3rem;
		background: var(--chat-bubble);
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}
	.bubble {
		cursor: pointer;
		-webkit-touch-callout: none;
		user-select: none;
	}
	.bubble.storyteller {
		box-shadow: inset 0.2rem 0 0 var(--heading);
	}
	.own .bubble {
		border-radius: 1rem 1rem 0.3rem 1rem;
		background: var(--chat-bubble-own);
	}
	.card {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		white-space: normal;
	}
	.card-icon {
		display: grid;
		color: var(--heading);
		font-size: 1.6em;
	}
	.card-words {
		display: grid;
	}
	.card-title {
		font-weight: 600;
	}
	.mention {
		font-weight: 600;
		color: var(--heading);
	}
	.mention.you {
		padding-inline: 0.15em;
		border-radius: var(--radius-sm);
		background: var(--chat-mention-you);
	}
	.quote {
		all: unset;
		box-sizing: border-box;
		display: grid;
		padding: 0.25rem 0.5rem;
		border-inline-start: 0.2rem solid var(--heading);
		border-radius: 0.3rem;
		background: var(--chat-quote);
		font-size: 0.85em;
		min-inline-size: 0;
		min-block-size: 1.5em;
		cursor: pointer;
		white-space: normal;
	}
	.quote:disabled {
		cursor: default;
	}
	.quote:focus-visible {
		box-shadow: var(--focus-glow);
	}
	.quote-who {
		font-weight: 600;
		color: var(--heading);
	}
	.quote-text {
		color: var(--on-surface-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.85em;
	}
	/* Asks for the Storyteller: as urgent as the count that warns (CountBadge). */
	.consult {
		color: var(--accent);
		font-size: 0.85em;
		font-weight: 600;
	}
	.pinned {
		display: inline-flex;
		color: var(--heading);
		font-size: 0.85em;
	}
	.edited {
		all: unset;
		cursor: pointer;
		color: var(--on-surface-muted);
		font-size: 0.85em;
		text-decoration: underline dotted;
		min-block-size: 1.5em;
	}
	.edited:focus-visible {
		box-shadow: var(--focus-glow);
	}
	.reaction {
		all: unset;
		cursor: pointer;
		display: inline-flex;
		gap: 0.25em;
		align-items: center;
		padding: 0.05rem 0.5rem;
		border-radius: var(--radius-full);
		border: 1px solid var(--chat-reaction-edge);
		font-size: 0.85em;
	}
	.reaction.mine {
		border-color: var(--heading);
		background: var(--chat-reaction-mine);
	}
	.reaction:focus-visible {
		box-shadow: var(--focus-glow);
	}
	/* Beside the bubble, never over a line: their place is kept, so showing them moves nothing. */
	.tools {
		display: flex;
		flex: none;
		align-self: center;
		visibility: hidden;
		background: var(--surface-raised);
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
	}
	.line:hover .tools,
	.line:focus-within .tools,
	.line.marked .tools {
		visibility: visible;
	}
	/* A thread too narrow for them beside a line has them above it: they take none of its words'
	   room while hidden, and never cover its words, or the button on a card, while shown. */
	@container chat-lines (max-width: 28rem) {
		.tools {
			position: absolute;
			inset-block-end: calc(100% - 0.4rem);
			inset-inline-end: 0;
		}
		.line.first .tools {
			inset-block-end: calc(100% - 1.6rem);
		}
		.line.first.own .tools {
			inset-block-end: calc(100% - 0.4rem);
		}
	}
</style>
