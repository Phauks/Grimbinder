<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import type { AccountChat } from '#lib/core/protocol/messages/messages-protocol.ts';
	import { messages } from './messages.svelte.ts';
	import MessagesPanel from './MessagesPanel.svelte';

	/**
	 * Told once to someone who joined a group's chat before it had channels: their yes covers them
	 * all. Closing it any way counts as read.
	 */
	interface Props {
		chat: AccountChat;
		wide: boolean;
		onLeave: () => void;
	}
	let { chat, wide, onLeave }: Props = $props();

	// Not asked again while this page stays open, also when the answer didn't get through.
	let told = $state<string[]>([]);
	const due = $derived(!!chat.tellOfChannels && !told.includes(chat.id));

	function know(): void {
		told = [...told, chat.id];
		void messages.knowChannels(chat.id).catch(() => {});
	}
</script>

<MessagesPanel
	bind:open={() => due, (open) => !open && due && know()}
	{wide}
	title={t('messages.channels.new', { name: chat.name })}
>
	<p>{t('messages.channels.newText')}</p>
	<ModalActions confirmLabel={t('messages.channels.gotIt')} onConfirm={know}>
		{#snippet start()}
			<Button
				variant="quiet"
				icon="signOut"
				onclick={() => {
					know();
					onLeave();
				}}>{t('messages.leave')}</Button
			>
		{/snippet}
	</ModalActions>
</MessagesPanel>

<style>
	p {
		margin: 0 0 var(--space-3);
	}
</style>
