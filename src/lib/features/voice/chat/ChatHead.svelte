<script lang="ts" module>
	/**
	 * On a phone, the name of an account's open chat (features/messages) is a drop-down of the other
	 * chats and All chats (Trevor: no Back buttons); `onOpen` with no id goes to the list. A game's
	 * chats are faces along the top instead (ChatStrip).
	 */
	export interface ChatSwitcher {
		/** Everything the list holds, this one included. */
		chats: readonly { id: string; title: string; unread?: number }[];
		current: string;
		onOpen: (id?: string) => void;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import type { RowPerson } from '#lib/features/friends/friends-protocol.ts';
	import ChatFace from './ChatFace.svelte';

	/** The top of an open chat, and of the room's rules under them: its face, name and who reads it. */
	interface Props {
		title: string;
		subtitle: string;
		picture?: string;
		group?: boolean;
		icon?: IconSlot;
		switcher?: ChatSwitcher;
		/** Its people's avatars, for an account's chat (ChatFace). */
		profiles?: readonly (RowPerson | null)[];
		/** Its own button at the end, such as Chat details. */
		end?: Snippet;
	}
	let { title, subtitle, picture, group = false, icon, switcher, profiles, end }: Props = $props();
</script>

<header class="head">
	{#if switcher}
		{@const { chats, current, onOpen } = switcher}
		<Menu
			label={t('voice.chat.switch', { name: title })}
			items={[
				{ value: '', label: t('voice.chat.back'), icon: 'messages', onSelect: () => onOpen() },
				...chats
					.filter((other) => other.id !== current)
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
	{#if end}<span class="end">{@render end()}</span>{/if}
</header>

{#snippet heading()}
	<ChatFace name={title} {picture} {group} {icon} {profiles} />
	<span class="title">
		<span class="name">{title}</span>
		<span class="who">{subtitle}</span>
	</span>
{/snippet}

<style>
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
	.end {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		flex: none;
		margin-inline-start: auto;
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
</style>
