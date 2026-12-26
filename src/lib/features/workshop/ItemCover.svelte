<script lang="ts">
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { drawnScene } from '#lib/features/board/backgrounds.ts';
	import BoardBackdrop from '#lib/features/board/BoardBackdrop.svelte';
	import SceneThumb from '#lib/features/board/SceneThumb.svelte';
	import { avatarPicture } from '#lib/features/player/avatar-picture.svelte.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { savedPlayerName } from '#lib/features/room/room-memory.svelte.ts';
	import StageArt from '#lib/ui/icons/StageArt.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import { coverOf, loadCover } from './item-covers.svelte.ts';

	/**
	 * A Workshop item's picture, filling its box (`coverOf`). A laurel is round the reader's own
	 * seat, as on its page. `live` draws a background moving, for the one large card on a page: a
	 * small one is a still picture, as a browser only keeps a few canvases alive.
	 */
	let { item, live = false }: { item: WorkshopItem; live?: boolean } = $props();

	const cover = $derived(coverOf(item));
	$effect(() => void loadCover(item));
	const name = savedPlayerName();
	let height = $state(0);
</script>

<span class="cover" bind:clientHeight={height}>
	{#if cover.kind === 'logo'}
		<img src={cover.src} alt="" loading="lazy" decoding="async" draggable="false" />
	{:else if cover.kind === 'scene' && live}
		<BoardBackdrop contained {...drawnScene(cover.scene)} />
	{:else if cover.kind === 'scene'}
		<SceneThumb scene={cover.scene} />
	{:else}
		<StageArt
			pictures={cover.kind === 'art' ? cover.pictures : undefined}
			icon={cover.kind === 'art' ? cover.icon : undefined}
		/>
		{#if cover.kind === 'laurel' && height}
			<span class="seat">
				<SeatDisc
					size={height * 0.52}
					{name}
					number={1}
					avatar={playerSettings.current.avatar}
					picture={avatarPicture.url}
					frame={cover.frame}
					growIn={false}
				/>
			</span>
		{/if}
	{/if}
</span>

<style>
	.cover {
		position: relative;
		isolation: isolate;
		display: block;
		width: 100%;
		height: 100%;
		overflow: hidden;
		background: var(--artwork-ground);
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.seat {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
	}
</style>
