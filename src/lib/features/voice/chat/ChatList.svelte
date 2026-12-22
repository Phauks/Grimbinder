<script lang="ts">
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { CONDUCT, speakerName, type Conversation } from './conversations.ts';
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
		if (last.from === you) return `${t('voice.chat.you')}: ${last.text}`;
		return chat.kind === 'private'
			? last.text
			: `${speakerName({ names }, last.from)}: ${last.text}`;
	}
	const time = (at: number) => intl.date(at, { hour: 'numeric', minute: '2-digit' });
</script>

<nav class="chats" aria-label={t('voice.chat.list')}>
	<ul>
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
						picture={chat.with ? pictures[chat.with] : undefined}
						group={chat.kind !== 'private'}
					/>
					<span class="main">
						<span class="top">
							<span class="name">{chat.title}</span>
							{#if last}<span class="muted">{time(last.at)}</span>{/if}
						</span>
						<span class="bottom">
							<span class="muted last">{preview(chat) || chat.subtitle}</span>
							{#if chat.unread}
								<span class="badge" aria-label={t('voice.chat.unread', { count: chat.unread })}>
									<CountBadge count={chat.unread} warn testid="chat-unread" />
								</span>
							{/if}
						</span>
					</span>
				</button>
			</li>
		{:else}
			<NoneState as="li" />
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
