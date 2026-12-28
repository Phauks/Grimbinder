<script lang="ts">
	import { itemCallId, type AccountChat } from '#lib/core/protocol/messages/messages-protocol.ts';
	import { channelName, chatTitle } from '#lib/features/messages/chat-view.ts';
	import { messages } from '#lib/features/messages/messages.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import { channelCall, type ChannelPlace } from './channel-call.svelte.ts';
	import ChannelFaces from './ChannelFaces.svelte';
	import { channelsTold, itemCallTold } from './told.svelte.ts';
	import { whoIsIn } from './who-is-in.svelte.ts';

	/**
	 * Where to talk while editing a Workshop item with others: the voice channels of this
	 * person's groups, and a call for just the people on the item (Trevor, 2026-12-27: calls
	 * belong to a group's channels "more so than to projects").
	 */
	interface Props {
		open?: boolean;
		item: string;
		name: string;
	}
	let { open = $bindable(false), item, name }: Props = $props();

	const talksIn = (chat: AccountChat) => chat.channels?.filter(({ voice }) => voice) ?? [];
	const groups = $derived((messages.chats ?? []).filter((chat) => talksIn(chat).length > 0));
	const watched = $derived(open ? groups.map(({ id }) => id).join() : '');
	$effect(() => {
		const stops = watched ? watched.split(',').map((chat) => whoIsIn.watch(chat)) : [];
		return () => stops.forEach((stop) => stop());
	});

	function join(place: ChannelPlace, group: boolean) {
		open = false;
		void channelCall.join(place);
		(group ? channelsTold : itemCallTold).keep();
	}
</script>

{#snippet row(place: ChannelPlace, label: string, group: boolean)}
	{@const here = whoIsIn.of(place.channel)}
	<button
		type="button"
		data-testid="call-place"
		data-place={place.channel}
		onclick={() => join(place, group)}
	>
		<Icon name={group ? 'sound' : 'accounts'} />
		<span class="name">{label}</span>
		{#if here.length}
			<span class="visually-hidden">{t('voice.call.here', { count: here.length })}</span>
			<ChannelFaces people={here} />
		{/if}
	</button>
{/snippet}

<BottomSheet bind:open title={t('beside-call.start')}>
	{#each groups as chat (chat.id)}
		{@const group = chatTitle(chat)}
		<h3>{group}</h3>
		{#each talksIn(chat) as channel (channel.id)}
			{@const label = channelName(chat, channel)}
			{@render row({ channel: channel.id, name: label, group }, label, true)}
		{/each}
	{/each}
	{#if groups.length && !channelsTold.done}<p>{t('voice-channels.everyoneSees')}</p>{/if}
	<div class:last={groups.length}>
		{@render row(
			{ channel: itemCallId(item), name, group: t('beside-call.item') },
			t('beside-call.justUs'),
			false
		)}
		{#if !itemCallTold.done}<p>{t('beside-call.everyoneSees')}</p>{/if}
	</div>
</BottomSheet>

<style>
	h3 {
		margin: 0;
		padding-block: var(--space-3) var(--space-1);
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	button {
		all: unset;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		inline-size: 100%;
		min-block-size: var(--tap-target);
		padding-inline: var(--space-2);
		border-radius: var(--radius-md);
		cursor: pointer;
	}
	button:hover {
		background: var(--surface-selected);
	}
	button:focus-visible {
		box-shadow: var(--focus-glow);
	}
	.name {
		flex: 1;
		min-inline-size: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	p {
		margin: 0;
		padding: var(--space-2);
		color: var(--on-surface-muted);
	}
	.last {
		margin-block-start: var(--space-3);
		padding-block-start: var(--space-2);
		border-block-start: var(--card-border);
	}
</style>
