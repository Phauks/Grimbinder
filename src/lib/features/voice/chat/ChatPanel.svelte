<script lang="ts">
	import { tick } from 'svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { hasTalks } from '#lib/core/sync/room-voice-talks.ts';
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { updatedText } from '#lib/features/join-rules/join-rules-text.ts';
	import TalkAskButton from '../talks/TalkAskButton.svelte';
	import {
		CONDUCT,
		conversationsOf,
		followedChat,
		latestFirst,
		type RoomConduct
	} from './conversations.ts';
	import ChatConduct from './ChatConduct.svelte';
	import ChatList from './ChatList.svelte';
	import ChatThread from './ChatThread.svelte';

	/**
	 * Chat in online play (Trevor, 2026-12-17: "chats are separate, not one long chain"): `wide`
	 * where there is room, the list beside the open chat; `narrow` on a phone or in a pane, the
	 * list, then one chat with a Back arrow to it (Trevor, 2026-12-23). It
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
		call.openChat = call.follows ? followedChat(open) : open;
		open = undefined;
	});
	/** A seated player may ask the Storyteller for a private talk in this game's call. */
	const asks = $derived(
		call.on && !!call.you && !!call.seats[call.you] && hasTalks(call.view?.communication)
	);
	const wide = $derived(layout === 'wide');
	const reading = $derived(call.openChat === CONDUCT ? conduct : undefined);
	const shown = $derived(
		reading
			? undefined
			: (chats.find((chat) => chat.id === call.openChat) ?? (wide ? chats[0] : undefined))
	);
	/** The call the open chat is in: the waiting room's has its own beside the room's chats. */
	const shownCall = $derived(shown?.call ?? call);
	const back = $derived(
		wide
			? undefined
			: {
					waiting: chats.reduce((sum, chat) => sum + (chat.id === shown?.id ? 0 : chat.unread), 0),
					onBack: toList
				}
	);

	let panel = $state<HTMLElement>();
	/** Where the list and the chat take turns, the keyboard's place goes along with them. */
	async function focusOn(selector: string): Promise<void> {
		if (wide) return;
		await tick();
		panel?.querySelector<HTMLElement>(selector)?.focus();
	}
	function choose(id: string): void {
		call.openChat = id;
		void focusOn('[data-testid="chat-back"]');
	}
	function toList(): void {
		const left = call.openChat ?? '';
		call.openChat = undefined;
		void focusOn(
			left === CONDUCT ? '[data-testid="chat-conduct-open"]' : `[data-chat="${CSS.escape(left)}"]`
		);
	}
	const conductAbout = $derived(
		conduct &&
			(conduct.acceptedAt
				? t('voice.chat.conductAccepted', {
						date: intl.date(conduct.acceptedAt, { day: 'numeric', month: 'short' })
					})
				: updatedText(conduct.rules))
	);
</script>

{#snippet talk()}<TalkAskButton {call} who={STORYTELLER} />{/snippet}

<section
	class="chat-panel {layout}"
	aria-label={t('voice.chat.title')}
	data-testid="chat-panel"
	bind:this={panel}
>
	{#if wide || (!shown && !reading)}
		<ChatList
			chats={latestFirst(chats)}
			names={call.names}
			pictures={call.pictures}
			you={call.follows?.id ?? call.you}
			current={reading ? CONDUCT : shown?.id}
			conduct={conductAbout}
			onOpen={choose}
		/>
	{/if}
	{#if shown}
		<ChatThread
			call={shownCall}
			chat={shown}
			{wide}
			{back}
			talk={asks && shown.id === STORYTELLER ? talk : undefined}
		/>
	{:else if reading}
		<ChatConduct rules={reading.rules} subtitle={conductAbout ?? ''} {back} />
	{:else if wide}
		<NoneState as="div" icon="messages" text={t('none.chats')} fill />
	{/if}
</section>

<style>
	.chat-panel {
		display: grid;
		block-size: 100%;
		min-block-size: 0;
	}
	.wide {
		grid-template-columns: minmax(12rem, 18rem) 1fr;
	}
	.wide > :global(nav) {
		border-inline-end: 1px solid var(--border);
	}
</style>
