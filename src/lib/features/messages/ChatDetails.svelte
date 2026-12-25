<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { messagePush } from '#lib/features/friends/invite-push.svelte.ts';
	import PushToggle from '#lib/features/friends/PushToggle.svelte';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import ChatChannels from './ChatChannels.svelte';
	import { chatTitle, nameOf } from './chat-view.ts';
	import {
		groupOfChat,
		MAX_CHAT_PEOPLE,
		type AccountChat,
		type ChatChannel,
		type ChatPerson
	} from '#lib/core/protocol/messages/messages-protocol.ts';
	import { messages } from './messages.svelte.ts';
	import MessagesPanel from './MessagesPanel.svelte';

	/**
	 * Chat details: who is in it, how long its messages stay, and what this account may change:
	 * be notified of new messages, add friends, leave, mute a group's channels, or as its owner manage them and turn its chat off.
	 */
	interface Props {
		open: boolean;
		wide: boolean;
		chat: AccountChat;
		busy: boolean;
		onAdd: () => void;
		onLeave: () => void;
		onSwitch: (off: boolean) => Promise<void>;
		run: (task: () => Promise<void>) => Promise<void>;
		/** Asks for a channel's new name, or a new channel's. */
		onName: (channel?: ChatChannel) => void;
	}
	let {
		open = $bindable(),
		wide,
		chat,
		busy,
		onAdd,
		onLeave,
		onSwitch,
		run,
		onName
	}: Props = $props();

	const group = $derived(groupOfChat(chat.id));
	const you = $derived<ChatPerson | undefined>(account.user);
	const people = $derived(you ? [you, ...chat.people] : chat.people);
</script>

{#snippet label(person: ChatPerson)}
	{person.id === you?.id ? t('messages.you', { name: nameOf(person) }) : nameOf(person)}
	{#if chat.waiting?.includes(person.id)}<span class="muted">{t('messages.waiting')}</span>{/if}
{/snippet}

<MessagesPanel bind:open {wide} title={chatTitle(chat)}>
	<div class="details" data-testid="chat-details">
		{#if !chat.notJoined}
			<PushToggle
				label={t('messages.notify')}
				push={messagePush}
				chosen={!!chat.notify}
				save={(on) => messages.notify(chat.id, on)}
				wanted={() => !!messages.chats?.some((other) => other.notify)}
			/>
		{/if}
		{#if group}
			{#if chat.owner}
				<Toggle
					label={t('messages.groupOn')}
					checked={chat.closed !== 'off'}
					onChange={(on) => onSwitch(!on)}
				/>
			{/if}
			{#if chat.channels}
				<ChatChannels
					{chat}
					channels={chat.channels}
					{busy}
					{run}
					{onName}
					onReport={() => (open = false)}
				/>
			{/if}
			<Button
				icon="groups"
				align="start"
				onclick={() => void goto(resolve('/groups/[code]', { code: group }))}
				>{t('messages.openGroup')}</Button
			>
		{:else}
			<h3>{t('messages.people')}</h3>
			<FriendRows
				items={people}
				key={(person) => person.id}
				testid="chat-people"
				none={{ icon: 'friends', text: t('none.people') }}
				person={(person) => person}
				{label}
			/>
			{#if chat.kind === 'several'}
				<Button
					icon="add"
					align="start"
					disabled={busy || people.length >= MAX_CHAT_PEOPLE}
					onclick={onAdd}>{t('messages.add')}</Button
				>
			{/if}
		{/if}
		{#if chat.kind !== 'pair' && !chat.notJoined}
			<Button icon="signOut" align="start" disabled={busy} onclick={onLeave}
				>{t('messages.leave')}</Button
			>
		{/if}
		<p class="muted">
			{t('messages.kept')}
			{#if group}{t('messages.groupHistory')}{/if}
		</p>
	</div>
</MessagesPanel>

<style>
	.details {
		display: grid;
		gap: var(--space-3);
	}
	h3 {
		margin: 0;
	}
	.muted {
		display: block;
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		font-weight: var(--text-weight);
	}
</style>
