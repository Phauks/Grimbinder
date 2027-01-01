<script lang="ts">
	import {
		drawLaurelLayers,
		FRAME_REACH,
		LAUREL_COLOURS,
		LAUREL_FACE_RADIUS,
		type Frame,
		type LaurelColour,
		type LaurelDrawing
	} from '#lib/core/frames/index.ts';
	import { avatarPicture } from '#lib/features/player/avatar-picture.svelte.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { savedPlayerName } from '#lib/features/room/room-memory.svelte.ts';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';

	/**
	 * The laurel being made round the player's own seat: as large as there is room for, and beside
	 * it as small as on a full board, where fine work is lost.
	 */
	let { drawing, colour }: { drawing: LaurelDrawing; colour: LaurelColour } = $props();
	const name = savedPlayerName();
	let width = $state(0);
	let height = $state(0);
	const reach = 1 + 2 * FRAME_REACH;
	const large = $derived(Math.min(width * 0.62, height * 0.82) / reach);
	const small = $derived(large * 0.24);

	const frame = $derived<Frame>({
		id: 'made-here',
		name: '',
		drawing: drawLaurelLayers(drawing, LAUREL_COLOURS[colour]),
		faceRadius: LAUREL_FACE_RADIUS,
		clipped: true
	});
</script>

<div class="sample" bind:clientWidth={width} bind:clientHeight={height} data-testid="laurel-sample">
	{#each [large, small] as size, i (i)}
		<span class="seat" style:width="{size * reach}px" style:height="{size * reach}px">
			{#if width}<SeatDisc
					{size}
					name={i ? '' : name}
					number={1}
					avatar={playerSettings.current.avatar}
					picture={avatarPicture.url}
					{frame}
					growIn={false}
				/>{/if}
		</span>
	{/each}
</div>

<style>
	.sample {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 4%;
		height: 100%;
		min-height: 0;
		overflow: hidden;
	}
	.seat {
		display: grid;
		flex: none;
		place-items: center;
	}
</style>
