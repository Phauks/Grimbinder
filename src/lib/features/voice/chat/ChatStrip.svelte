<script lang="ts" module>
	/** The open chat's pinned messages: how many, and what shows them. */
	export interface PinnedButton {
		count: number;
		onOpen: () => void;
	}
</script>

<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { fadeMore } from '#lib/ui/fade-more.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import SideScrollbar from '#lib/ui/primitives/SideScrollbar.svelte';
	import ChatFace from './ChatFace.svelte';
	import { chatIcon, type Conversation } from './conversations.ts';

	/**
	 * Every chat of a game as a face along the top of the open one, where there is no room for the
	 * list beside it (Trevor, 2026-12-23, "Need better chat nav"; he picked "A: faces along the
	 * top"): each one tap away with its unread count, and an arrow at the end to the whole list.
	 */
	interface Props {
		chats: readonly Conversation[];
		pictures: Readonly<Record<string, string>>;
		/** The open chat's id. */
		current?: string;
		onOpen: (id: string) => void;
		/** Opens the whole list. */
		onList: () => void;
		/** None while no chat is open, as over the room's rules. */
		pins?: PinnedButton;
	}
	let { chats, pictures, current, onOpen, onList, pins }: Props = $props();

	/** Waiting in the chats that aren't open, some of them perhaps past the row's edge. */
	const waiting = $derived(
		chats.reduce((sum, chat) => sum + (chat.id === current ? 0 : chat.unread), 0)
	);
	const named = (name: string, count: number) =>
		count ? t('voice.chat.withUnread', { name, count }) : name;

	let row = $state<HTMLElement>();
	// The open chat's face in view, also when it was opened from the list or from a seat.
	$effect(() => {
		const face = current && row?.querySelector(`[data-chat="${CSS.escape(current)}"]`);
		if (face) face.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	});
</script>

<div class="strip">
	<nav class="chats" aria-label={t('voice.chat.list')} bind:this={row} {@attach fadeMore('x')}>
		{#each chats as chat (chat.id)}
			<button
				type="button"
				class="chat"
				aria-label={named(chat.title, chat.unread)}
				aria-current={chat.id === current || undefined}
				data-testid="chat-strip-item"
				data-chat={chat.id}
				onclick={() => onOpen(chat.id)}
			>
				<span class="face">
					<ChatFace
						name={chat.title}
						picture={chat.with ? pictures[chat.with] : undefined}
						group={chat.kind !== 'private'}
						icon={chatIcon(chat)}
						size="small"
					/>
					{#if chat.unread}<span class="count"
							><CountBadge count={chat.unread} warn testid="chat-unread" /></span
						>{/if}
				</span>
				<span class="name">{chat.title}</span>
			</button>
		{/each}
	</nav>
	<SideScrollbar {row} label={t('voice.chat.list')} />
	<div class="end">
		<span class="face">
			<IconButton
				icon="pinFace"
				label={t('voice.chat.pins')}
				disabled={!pins?.count}
				data-testid="chat-pins"
				onclick={() => pins?.onOpen()}
			/>
			{#if pins?.count}<span class="count"><CountBadge count={pins.count} /></span>{/if}
		</span>
		<span class="face">
			<IconButton
				icon="expand"
				label={named(t('voice.chat.back'), waiting)}
				data-testid="chat-strip-list"
				onclick={onList}
			/>
			{#if waiting}<span class="count"><CountBadge count={waiting} warn /></span>{/if}
		</span>
	</div>
</div>

<style>
	.strip {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		border-block-end: 1px solid var(--border);
		/* Under the open chat's mark, not over it. */
		--bar-bottom: calc(-0.6 * var(--u));
	}
	.chats {
		display: flex;
		gap: var(--space-1);
		min-inline-size: 0;
		padding: var(--space-2) var(--space-2) 0;
		overflow-x: auto;
		/* A finger swipes it; a mouse has SideScrollbar under it. */
		scrollbar-width: none;
	}
	.chats::-webkit-scrollbar {
		display: none;
	}
	.chat {
		all: unset;
		box-sizing: border-box;
		flex: none;
		display: grid;
		justify-items: center;
		gap: 0.15rem;
		min-inline-size: 3.4rem;
		max-inline-size: 6rem;
		min-block-size: var(--tap-target);
		padding-inline: 0.25rem;
		padding-block-end: var(--space-1);
		border-block-end: 0.2rem solid transparent;
		color: var(--on-surface-muted);
		font-size: 0.8em;
		cursor: pointer;
	}
	.chat:hover {
		color: var(--on-surface);
	}
	.chat:focus-visible {
		box-shadow: var(--focus-glow);
	}
	.chat[aria-current] {
		border-block-end-color: var(--heading);
		color: var(--heading);
		font-weight: 600;
	}
	.name {
		max-inline-size: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.face {
		position: relative;
		display: grid;
		font-size: 1rem;
	}
	/* Over the face's corner, so a count coming or going moves nothing. */
	.count {
		position: absolute;
		inset-block-start: -0.2rem;
		inset-inline-end: -0.35rem;
		font-size: 0.7rem;
		pointer-events: none;
	}
	.end .count {
		inset: 0.1rem 0.1rem auto auto;
	}
	.end {
		display: flex;
		align-items: center;
		padding-inline: var(--space-1);
		border-inline-start: 1px solid var(--border);
	}
</style>
