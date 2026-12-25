<script lang="ts">
	import { FRAME_REACH, type Frame } from '#lib/core/frames/index.ts';
	import { avatarPicture } from '#lib/features/player/avatar-picture.svelte.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { savedPlayerName } from '#lib/features/room/room-memory.svelte.ts';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';

	/** The player's own seat in a frame, as large as a laurel's or a motion's page has room for. */
	let { frame }: { frame: Frame | undefined } = $props();
	const name = savedPlayerName();
	let width = $state(0);
	let screenHeight = $state(0);
	const size = $derived(Math.max(0, Math.min(width * 0.36, screenHeight * 0.2)));
</script>

<svelte:window bind:innerHeight={screenHeight} />

<div class="preview" bind:clientWidth={width}>
	<div class="seat" data-testid="laurel-seat" style:padding="{FRAME_REACH * 1.1 * size}px">
		{#if size && frame}<SeatDisc
				{size}
				{name}
				number={1}
				avatar={playerSettings.current.avatar}
				picture={avatarPicture.url}
				{frame}
				growIn={false}
			/>{/if}
	</div>
</div>

<style>
	.preview {
		display: grid;
	}
	.seat {
		justify-self: center;
	}
</style>
