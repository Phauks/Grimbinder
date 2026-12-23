<script lang="ts">
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import { updatedText } from '#lib/features/join-rules/join-rules-text.ts';
	import { CONDUCT, conversationsOf, type RoomConduct } from './conversations.ts';
	import ChatConduct from './ChatConduct.svelte';
	import ChatList from './ChatList.svelte';
	import ChatThread from './ChatThread.svelte';

	/**
	 * Chat in online play (Trevor, 2026-12-17: "chats are separate, not one long chain"; he
	 * picked "A: list of chats, then one chat"): `narrow` on a phone, the list and then one chat
	 * with a way back to the list; `wide` where there is room, the list beside the open chat. It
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
	let opened = $state<string>();
	$effect(() => {
		if (open === undefined) return;
		opened = open;
		open = undefined;
	});
	const wide = $derived(layout === 'wide');
	const reading = $derived(opened === CONDUCT ? conduct : undefined);
	const shown = $derived(
		reading
			? undefined
			: (chats.find((chat) => chat.id === opened) ?? (wide ? chats[0] : undefined))
	);
	const conductAbout = $derived(
		conduct &&
			(conduct.acceptedAt
				? t('voice.chat.conductAccepted', {
						date: intl.date(conduct.acceptedAt, { day: 'numeric', month: 'short' })
					})
				: updatedText(conduct.rules))
	);
	const switcher = $derived(
		wide
			? undefined
			: {
					chats: conduct ? [...chats, { id: CONDUCT, title: t('voice.chat.conduct') }] : chats,
					current: reading ? CONDUCT : (shown?.id ?? ''),
					onOpen: (id?: string) => (opened = id)
				}
	);
</script>

<section class="chat-panel {layout}" aria-label={t('voice.chat.title')} data-testid="chat-panel">
	{#if wide || !(shown || reading)}
		<ChatList
			{chats}
			names={call.names}
			pictures={call.pictures}
			you={call.you}
			current={reading ? CONDUCT : shown?.id}
			conduct={conductAbout}
			onOpen={(id) => (opened = id)}
		/>
	{/if}
	{#if reading}
		<ChatConduct rules={reading.rules} subtitle={conductAbout ?? ''} {switcher} />
	{:else if shown}
		<ChatThread call={shown.call ?? call} chat={shown} {wide} {switcher} />
	{/if}
</section>

<style>
	.chat-panel {
		display: grid;
		block-size: 100%;
		min-block-size: 0;
		background: var(--surface);
	}
	.wide {
		grid-template-columns: minmax(12rem, 18rem) 1fr;
	}
	.wide > :global(nav) {
		border-inline-end: 1px solid var(--border);
	}
</style>
