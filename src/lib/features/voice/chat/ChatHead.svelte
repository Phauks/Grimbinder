<script lang="ts" module>
	/**
	 * The way back to the list of chats, where it isn't beside the open one: an arrow with what
	 * waits in the others (Trevor, 2026-12-23, "don't love the dropdown"; he picked "Back arrow,
	 * laptop and phone"). A game's chats and an account's alike.
	 */
	export interface ChatBack {
		/** Unread messages in the other chats. */
		waiting: number;
		onBack: () => void;
		/** Where it goes, when that isn't the list. */
		label?: string;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import BackButton from '#lib/ui/primitives/BackButton.svelte';
	import type { RowPerson } from '#lib/core/protocol/friends/friends-protocol.ts';
	import NameText from '#lib/ui/primitives/NameText.svelte';
	import ChatFace from './ChatFace.svelte';

	/** The top of an open chat, and of the room's rules under them: its face, name and who reads it. */
	interface Props {
		title: string;
		/** The colour one person picked for their name, for their private chat. */
		colour?: string;
		subtitle: string;
		picture?: string;
		group?: boolean;
		icon?: IconSlot;
		back?: ChatBack;
		/** Its people's avatars, for an account's chat (ChatFace). */
		profiles?: readonly (RowPerson | null)[];
		/** Its own button at the end, such as Chat details. */
		end?: Snippet;
	}
	let {
		title,
		colour,
		subtitle,
		picture,
		group = false,
		icon,
		back,
		profiles,
		end
	}: Props = $props();
	const backTo = $derived(back?.label ?? t('voice.chat.back'));
</script>

<header class="head">
	{#if back}
		<BackButton
			label={back.waiting
				? t('voice.chat.withUnread', { name: backTo, count: back.waiting })
				: backTo}
			hideLabel
			count={back.waiting}
			class="to-list"
			data-testid="chat-back"
			onclick={back.onBack}
		/>
	{/if}
	<ChatFace name={title} {picture} {group} {icon} {profiles} size={back ? 'small' : 'medium'} />
	<span class="title">
		<span class="name"><NameText name={title} {colour} /></span>
		<span class="who">{subtitle}</span>
	</span>
	{#if end}<span class="end">{@render end()}</span>{/if}
</header>

<style>
	.head {
		display: flex;
		gap: var(--space-2);
		align-items: center;
		padding: var(--space-2) var(--space-3);
		border-block-end: 1px solid var(--border);
	}
	/* Its arrow starts where the lines' faces do. */
	.head :global(.to-list) {
		flex: none;
		color: var(--heading);
		font-size: 1.1em;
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
