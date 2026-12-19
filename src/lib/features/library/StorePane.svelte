<script lang="ts">
	import type { GameData } from '#lib/core/data/index.ts';
	import AchievementsPane from './AchievementsPane.svelte';
	import ArtPane from './ArtPane.svelte';
	import CardsPane from './CardsPane.svelte';
	import { achievementsAt, artAt, cardSetAt, modeAt } from './item-files.ts';
	import ModePane from './ModePane.svelte';

	/**
	 * The pane for a Library item kept in its own store: a game mode or special rule, an art pack
	 * an achievements set or an info token set, whichever `itemKey` names.
	 */
	interface Props {
		open?: boolean;
		itemKey: string;
		data: GameData | undefined;
		inline: boolean;
	}

	let { open = $bindable(false), itemKey, data, inline }: Props = $props();
	const mode = $derived(modeAt(itemKey));
	const pack = $derived(artAt(itemKey));
	const set = $derived(achievementsAt(itemKey));
	const cards = $derived(cardSetAt(itemKey));
</script>

{#if mode}
	<ModePane bind:open {mode} {inline} />
{:else if pack}
	<ArtPane bind:open {pack} {data} {inline} />
{:else if set}
	<AchievementsPane bind:open {set} {inline} />
{:else if cards}
	<CardsPane bind:open item={cards} {inline} />
{/if}
