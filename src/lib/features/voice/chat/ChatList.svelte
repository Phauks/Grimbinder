<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import {
		chatIcon,
		chatTime,
		CONDUCT,
		happenedWords,
		lineWords,
		speakerName,
		type Conversation
	} from './conversations.ts';
	import NameText from '#lib/ui/primitives/NameText.svelte';
	import ChatFace from './ChatFace.svelte';

	/** The list of chats, each with its last line and unread count (Trevor picked A, 2026-12-17). */
	interface Props {
		chats: readonly Conversation[];
		names: Readonly<Record<string, string>>;
		pictures: Readonly<Record<string, string>>;
		you?: string;
		/** The chat shown beside the list, where there is room for both. */
		current?: string;
		/** The room's rules of conduct, in a few words, kept in view under every chat. */
		conduct?: string;
		onOpen: (id: string) => void;
	}
	let { chats, names, pictures, you, current, conduct, onOpen }: Props = $props();

	function preview(chat: Conversation): string {
		const last = chat.lines.at(-1);
		if (!last) return '';
		if (last.event?.kind === 'follows' || last.event?.kind === 'unfollows')
			return happenedWords(chat.call ?? { names, you }, last);
		const words = lineWords(last);
		if (chat.readAs && last.from === chat.readAs)
			return `${speakerName({ names }, last.from)}: ${words}`;
		if (last.from === (chat.call?.you ?? you)) return `${t('voice.chat.you')}: ${words}`;
		return chat.kind === 'private'
			? words
			: `${speakerName(chat.call ?? { names }, last.from)}: ${words}`;
	}
</script>

{#snippet unread(count: number)}
	{#if count}
		<span class="badge" aria-label={t('voice.chat.unread', { count })}>
			<CountBadge {count} warn testid="chat-unread" />
		</span>
	{/if}
{/snippet}

<nav class="chats" aria-label={t('voice.chat.list')}>
	<ul {@attach moreGlow}>
		{#each chats as chat (chat.id)}
			{@const last = chat.lines.at(-1)}
			<li>
				<button
					class="chat"
					class:current={chat.id === current}
					type="button"
					aria-current={chat.id === current || undefined}
					data-testid="chat-list-item"
					data-chat={chat.id}
					onclick={() => onOpen(chat.id)}
				>
					<ChatFace
						name={chat.title}
						picture={chat.with ? (chat.call?.pictures ?? pictures)[chat.with] : undefined}
						group={chat.kind !== 'private'}
						icon={chatIcon(chat)}
						profiles={chat.profiles}
					/>
					<span class="main">
						<span class="top">
							<span class="name"><NameText name={chat.title} colour={chat.colour} /></span>
							{#if last}<span class="muted">{chatTime(last.at)}</span>{/if}
						</span>
						<span class="bottom">
							<span class="muted last">{preview(chat) || chat.subtitle}</span>
							{@render unread(chat.unread)}
						</span>
					</span>
				</button>
			</li>
		{:else}
			<NoneState as="li" icon="messages" text={t('none.chats')} fill />
		{/each}
	</ul>
	{#if conduct}
		<button
			class="chat conduct"
			class:current={current === CONDUCT}
			type="button"
			aria-current={current === CONDUCT || undefined}
			data-testid="chat-conduct-open"
			onclick={() => onOpen(CONDUCT)}
		>
			<ChatFace name={t('voice.chat.conduct')} icon="conduct" />
			<span class="main">
				<span class="name">{t('voice.chat.conduct')}</span>
				<span class="muted last">{conduct}</span>
			</span>
		</button>
	{/if}
</nav>

<style>
	.chats {
		display: grid;
		grid-template-rows: 1fr auto;
		min-block-size: 0;
	}
	ul {
		overflow: auto;
		min-block-size: 0;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.chat {
		all: unset;
		box-sizing: border-box;
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-2);
		align-items: center;
		inline-size: 100%;
		min-block-size: var(--tap-target);
		padding: var(--space-2) var(--space-3);
		cursor: pointer;
	}
	.chat:hover {
		background: var(--surface-hover);
	}
	.chat:focus-visible {
		box-shadow: var(--focus-glow);
	}
	.chat.current {
		background: var(--surface-selected);
	}
	.conduct {
		border-block-start: 1px solid var(--border);
	}
	.main {
		display: grid;
		min-inline-size: 0;
	}
	.top,
	.bottom {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		justify-content: space-between;
		min-inline-size: 0;
	}
	.name {
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.85em;
		flex: none;
	}
	.last {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.badge {
		flex: none;
	}
</style>
