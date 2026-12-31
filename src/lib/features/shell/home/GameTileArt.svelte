<script lang="ts">
	import CoverPicture from '#lib/features/workshop/CoverPicture.svelte';
	import ItemCover from '#lib/features/workshop/ItemCover.svelte';
	import type { HomeGame } from './home-games.ts';

	/** A game on Home, in play: drawn from its file here, or its Workshop item's close-up. */
	let { game }: { game: HomeGame } = $props();
</script>

{#if game.item}
	<ItemCover item={{ id: game.item, kind: 'game', needs: [] }} icon={game.icon} />
{:else}
	<CoverPicture
		cover={game.closeUp
			? { kind: 'close-up', shown: game.closeUp, id: game.value }
			: { kind: 'icon', icon: game.icon }}
	/>
{/if}
