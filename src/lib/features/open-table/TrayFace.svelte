<script lang="ts">
	import { PIECE_SIZE, TRAY_RIM } from '#lib/core/open-table/pieces.ts';

	/** A dice tray: felt in its own colour between wooden sides (Trevor, 2027-01-01). */
	let { colour, width = PIECE_SIZE.tray.width }: { colour: string; width?: number } = $props();
</script>

<span class="tray" style:background-color={colour} style:--rim={TRAY_RIM / width}></span>

<style>
	.tray {
		box-sizing: border-box;
		display: block;
		width: 100%;
		height: 100%;
		border: calc(var(--piece-width) * var(--rim)) solid var(--tray-wood);
		border-radius: calc(var(--piece-width) * 0.05);
		background-image: var(--tray-light);
		box-shadow: var(--piece-shadow), var(--tray-shade);
	}
</style>
