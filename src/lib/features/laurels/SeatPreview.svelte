<script lang="ts">
	import { FRAME_REACH, type Frame } from '#lib/core/frames/index.ts';
	import { avatarPicture } from '#lib/features/player/avatar-picture.svelte.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { savedPlayerName } from '#lib/features/room/room-memory.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { animationsOn } from '#lib/ui/animations.svelte.ts';
	import PreviewCorner from '#lib/ui/layout/PreviewCorner.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';

	/**
	 * The player's own seat in a frame, as large as a laurel's or a motion's page has room for.
	 * Play draws it again from the start (Trevor, 2026-12-28): the laurel arrives as when its
	 * player joins, and its motion begins again.
	 */
	let { frame }: { frame: Frame | undefined } = $props();
	const name = savedPlayerName();
	let width = $state(0);
	let screenHeight = $state(0);
	const size = $derived(Math.max(0, Math.min(width * 0.36, screenHeight * 0.2)));
	let plays = $state(0);
</script>

<svelte:window bind:innerHeight={screenHeight} />

<div class="preview" bind:clientWidth={width}>
	<div class="seat" data-testid="laurel-seat" style:padding="{FRAME_REACH * 1.1 * size}px">
		{#key plays}{#if size && frame}<SeatDisc
					{size}
					{name}
					number={1}
					avatar={playerSettings.current.avatar}
					picture={avatarPicture.url}
					{frame}
					growIn={false}
					arriving={plays > 0}
				/>{/if}{/key}
	</div>
	<PreviewCorner>
		<IconButton
			outlined
			icon="timerStart"
			label={t('common.playAgain')}
			disabled={!frame?.drawing.length || !animationsOn()}
			onclick={() => plays++}
		/>
	</PreviewCorner>
</div>

<style>
	.preview {
		position: relative;
		display: grid;
	}
	.seat {
		justify-self: center;
	}
</style>
