<script lang="ts">
	import { untrack } from 'svelte';
	import ItemCover from '#lib/features/workshop/ItemCover.svelte';
	import { kindIcon } from '#lib/features/workshop/workshop-text.ts';
	import StageArt from '#lib/ui/icons/StageArt.svelte';
	import { coverItem, loadPicture, pictureOf } from './game-pictures.svelte.ts';

	/** A game's picture, 16:9 whatever it has, so nothing moves as it arrives (plan M272). */
	interface Props {
		game: string;
		/** On its own page: the picture its maker chose, where there is one. */
		large?: boolean;
	}
	let { game, large = false }: Props = $props();

	$effect(() => {
		const shown = game;
		if (large) untrack(() => void loadPicture(shown));
	});
	const own = $derived(large ? pictureOf(game) : null);
	const cover = $derived(coverItem(game));
</script>

<span class="picture" data-testid={large ? 'game-picture' : undefined}>
	{#if own}<img src={own} alt="" decoding="async" draggable="false" />
	{:else if own === undefined || cover === 'coming'}<StageArt />
	{:else if cover}<ItemCover item={cover} />
	{:else}<StageArt icon={kindIcon('game')} />{/if}
</span>

<style>
	.picture {
		display: block;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		background: var(--artwork-ground);
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
