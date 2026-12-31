<script lang="ts">
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import CoverPicture from './CoverPicture.svelte';
	import { coverOf, loadCover, type CoverItem } from './item-covers.svelte.ts';

	/**
	 * A Workshop item's picture, filling its box (`coverOf`). `live` draws a background moving,
	 * for the one large card on a page: a small one is a still picture, as a browser only keeps a
	 * few canvases alive.
	 */
	interface Props {
		item: CoverItem;
		live?: boolean;
		/** What stands in when it has no picture; its kind's when left out. */
		icon?: IconSlot;
	}
	let { item, live = false, icon }: Props = $props();

	const cover = $derived(coverOf(item, icon));
	$effect(() => void loadCover(item));
</script>

<CoverPicture {cover} {live} />
