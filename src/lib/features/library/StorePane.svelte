<script lang="ts">
	import type { GameData } from '#lib/core/data/index.ts';
	import AchievementsPane from './AchievementsPane.svelte';
	import ArtPane from './ArtPane.svelte';
	import BundlePane from './BundlePane.svelte';
	import CardsPane from './CardsPane.svelte';
	import ClockPane from './ClockPane.svelte';
	import {
		achievementsAt,
		artAt,
		bundleAt,
		cardSetAt,
		clockAt,
		laurelAt,
		modeAt,
		themeAt
	} from './item-files.ts';
	import LaurelPane from './LaurelPane.svelte';
	import ModePane from './ModePane.svelte';
	import ThemePane from './ThemePane.svelte';

	/**
	 * The pane for a Library item kept in its own store: a game, game mode or special rule, an art
	 * pack, an achievements set, a laurel, an info token set, a theme, a nomination clock or a
	 * collection, whichever `itemKey` names.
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
	const laurel = $derived(laurelAt(itemKey));
	const cards = $derived(cardSetAt(itemKey));
	const bundle = $derived(bundleAt(itemKey));
	const theme = $derived(themeAt(itemKey));
	const clock = $derived(clockAt(itemKey));
</script>

{#if mode}
	<ModePane bind:open {mode} {inline} />
{:else if pack}
	<ArtPane bind:open {pack} {data} {inline} />
{:else if set}
	<AchievementsPane bind:open {set} {inline} />
{:else if laurel}
	<LaurelPane bind:open {laurel} {inline} />
{:else if cards}
	<CardsPane bind:open item={cards} {inline} />
{:else if bundle}
	<BundlePane bind:open {bundle} {inline} />
{:else if theme}
	<ThemePane bind:open {theme} {inline} />
{:else if clock}
	<ClockPane bind:open {clock} {inline} />
{/if}
