<script lang="ts">
	import type { GameData } from '#lib/core/data/index.ts';
	import ArtPane from './ArtPane.svelte';
	import CardsPane from './CardsPane.svelte';
	import type { StoredItem } from './item-files.ts';
	import ModePane from './ModePane.svelte';

	/**
	 * The pane of a Library item kept in its own store: a game mode or special rule, an art pack
	 * or an info token set.
	 */
	interface Props {
		open?: boolean;
		stored: StoredItem;
		data: GameData | undefined;
		inline: boolean;
	}

	let { open = $bindable(false), stored, data, inline }: Props = $props();
</script>

{#if stored.kind === 'mode'}
	<ModePane bind:open mode={stored.mode} {inline} />
{:else if stored.kind === 'art'}
	<ArtPane bind:open pack={stored.pack} {data} {inline} />
{:else}
	<CardsPane bind:open item={stored.item} {inline} />
{/if}
