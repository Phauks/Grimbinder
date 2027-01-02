<script lang="ts">
	import type { GameData } from '#lib/core/data/index.ts';
	import AchievementsPane from './AchievementsPane.svelte';
	import ArtPane from './ArtPane.svelte';
	import BackgroundPane from './BackgroundPane.svelte';
	import BundlePane from './BundlePane.svelte';
	import CardsPane from './CardsPane.svelte';
	import ClockPane from './ClockPane.svelte';
	import DicePane from './DicePane.svelte';
	import ConnectorPane from './ConnectorPane.svelte';
	import ConverterPane from './ConverterPane.svelte';
	import {
		achievementsAt,
		artAt,
		backgroundAt,
		bundleAt,
		cardSetAt,
		clockAt,
		diceAt,
		connectorAt,
		converterAt,
		laurelAt,
		modeAt,
		motionAt,
		soundAt,
		dataAt,
		tableAt,
		themeAt
	} from './item-files.ts';
	import LaurelPane from './LaurelPane.svelte';
	import ModePane from './ModePane.svelte';
	import MotionPane from './MotionPane.svelte';
	import SoundPane from './SoundPane.svelte';
	import TablePane from './TablePane.svelte';
	import ThemePane from './ThemePane.svelte';
	import DataPane from './DataPane.svelte';

	/**
	 * The pane for a Library item kept in its own store: a game, game mode or special rule, an art
	 * pack, an achievements set, a laurel, a laurel motion, an info token set, a theme, a nomination
	 * clock, a table, a dice set, a sound pack, a data pack, a background, a connector, a converter or a collection, whichever
	 * `itemKey` names.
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
	const motion = $derived(motionAt(itemKey));
	const cards = $derived(cardSetAt(itemKey));
	const bundle = $derived(bundleAt(itemKey));
	const theme = $derived(themeAt(itemKey));
	const clock = $derived(clockAt(itemKey));
	const table = $derived(tableAt(itemKey));
	const dice = $derived(diceAt(itemKey));
	const sounds = $derived(soundAt(itemKey));
	const words = $derived(dataAt(itemKey));
	const background = $derived(backgroundAt(itemKey));
	const connector = $derived(connectorAt(itemKey));
	const converter = $derived(converterAt(itemKey));
</script>

{#if mode}
	<ModePane bind:open {mode} {inline} />
{:else if pack}
	<ArtPane bind:open {pack} {data} {inline} />
{:else if set}
	<AchievementsPane bind:open {set} {inline} />
{:else if laurel}
	<LaurelPane bind:open {laurel} {inline} />
{:else if motion}
	<MotionPane bind:open {motion} {inline} />
{:else if cards}
	<CardsPane bind:open item={cards} {inline} />
{:else if bundle}
	<BundlePane bind:open {bundle} {inline} />
{:else if theme}
	<ThemePane bind:open {theme} {inline} />
{:else if clock}
	<ClockPane bind:open {clock} {inline} />
{:else if table}
	<TablePane bind:open {table} {inline} />
{:else if dice}
	<DicePane bind:open set={dice} {inline} />
{:else if sounds}
	<SoundPane bind:open pack={sounds} {inline} />
{:else if words}
	<DataPane bind:open pack={words} {inline} />
{:else if background}
	<BackgroundPane bind:open {background} {inline} />
{:else if connector}
	<ConnectorPane bind:open {connector} {inline} />
{:else if converter}
	<ConverterPane bind:open {converter} {inline} />
{/if}
