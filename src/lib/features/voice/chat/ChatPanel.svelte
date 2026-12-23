<script lang="ts">
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { updatedText } from '#lib/features/join-rules/join-rules-text.ts';
	import { CONDUCT, conversationsOf, type RoomConduct } from './conversations.ts';
	import ChatConduct from './ChatConduct.svelte';
	import ChatList from './ChatList.svelte';
	import ChatStrip, { type PinnedButton } from './ChatStrip.svelte';
	import ChatThread from './ChatThread.svelte';

	/**
	 * Chat in online play (Trevor, 2026-12-17: "chats are separate, not one long chain"): `wide`
	 * where there is room, the list beside the open chat; `narrow` on a phone or in a pane, the
	 * chats as faces along the top of the open one (Trevor, 2026-12-23), the list in a sheet. It
	 * fills the place it is put in (a phone's Chat tab, a laptop's column, the Storyteller's pane).
	 * Which chats there are, and who may write in each, the game and the room decide.
	 */
	interface Props {
		call: VoiceCall;
		layout: 'narrow' | 'wide';
		/** A chat to open, by id, from elsewhere (a player's seat or row); cleared once opened. */
		open?: string;
		/** The room's rules of conduct, under every chat; none in a room without any. */
		conduct?: RoomConduct;
	}
	let { call, layout, open = $bindable(), conduct }: Props = $props();

	const chats = $derived(conversationsOf(call, call.chatRead));
	$effect(() => {
		if (open === undefined) return;
		call.openChat = open;
		open = undefined;
	});
	let listOpen = $state(false);
	function choose(id: string): void {
		call.openChat = id;
		listOpen = false;
	}
	const wide = $derived(layout === 'wide');
	const reading = $derived(call.openChat === CONDUCT ? conduct : undefined);
	const shown = $derived(
		reading ? undefined : (chats.find((chat) => chat.id === call.openChat) ?? chats[0])
	);
	const conductAbout = $derived(
		conduct &&
			(conduct.acceptedAt
				? t('voice.chat.conductAccepted', {
						date: intl.date(conduct.acceptedAt, { day: 'numeric', month: 'short' })
					})
				: updatedText(conduct.rules))
	);
</script>

{#snippet list()}
	<ChatList
		{chats}
		names={call.names}
		pictures={call.pictures}
		you={call.you}
		current={reading ? CONDUCT : shown?.id}
		conduct={conductAbout}
		onOpen={choose}
	/>
{/snippet}
{#snippet strip(pins?: PinnedButton)}
	<ChatStrip
		{chats}
		pictures={call.pictures}
		current={shown?.id}
		onOpen={choose}
		onList={() => (listOpen = true)}
		{pins}
	/>
{/snippet}

<section class="chat-panel {layout}" aria-label={t('voice.chat.title')} data-testid="chat-panel">
	{#if wide}{@render list()}{/if}
	{#if shown}
		<ChatThread call={shown.call ?? call} chat={shown} {wide} head={wide ? undefined : strip} />
	{:else}
		<div class="open">
			{#if !wide}{@render strip()}{/if}
			{#if reading}
				<ChatConduct rules={reading.rules} subtitle={conductAbout ?? ''} />
			{:else}
				<NoneState as="div" icon="messages" text={t('none.chats')} fill />
			{/if}
		</div>
	{/if}
</section>
{#if !wide}
	<BottomSheet bind:open={listOpen} title={t('voice.chat.list')}>{@render list()}</BottomSheet>
{/if}

<style>
	.chat-panel {
		display: grid;
		block-size: 100%;
		min-block-size: 0;
	}
	.open {
		display: flex;
		flex-direction: column;
		min-block-size: 0;
	}
	.open > :global(section) {
		flex: 1;
	}
	.wide {
		grid-template-columns: minmax(12rem, 18rem) 1fr;
	}
	.wide > :global(nav) {
		border-inline-end: 1px solid var(--border);
	}
</style>
