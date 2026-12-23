<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import ChatPanel from './chat/ChatPanel.svelte';
	import { gameCallOf } from './game-call.svelte.ts';
	import { playersDialog } from '#lib/features/room/players-dialog.svelte.ts';

	/**
	 * The game's chat wherever it is put (Trevor, 2026-12-17: video and messages are
	 * foundational): a phone's Chat tab and the Storyteller's pane. The list beside the open chat
	 * where the place is wide enough, else one then the other. None outside a room.
	 */
	const gameCall = gameCallOf();
	let width = $state(0);
	/** Wide enough for the list and a chat side by side, in rem. */
	const WIDE_REM = 36;
	const rem = $derived(
		typeof document === 'undefined'
			? 16
			: parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
	);
	const layout = $derived(width >= WIDE_REM * rem ? 'wide' : 'narrow');
</script>

<div class="chat-here" bind:clientWidth={width} data-testid="chat-here">
	{#if gameCall?.call}<ChatPanel
			call={gameCall.call}
			{layout}
			conduct={gameCall.conduct}
			bind:open={playersDialog.chatWith}
		/>{:else}<NoneState as="div" icon="messages" text={t('none.chats')} fill />{/if}
</div>

<style>
	.chat-here {
		block-size: 100%;
		min-block-size: 0;
	}
</style>
