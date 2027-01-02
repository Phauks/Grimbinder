<script lang="ts">
	import type { Snippet } from 'svelte';
	import { PLAYING_CARD } from '#lib/core/open-table/piece-colours.ts';

	/**
	 * A card as a thing on the table: its paper, its edge and its back, as wide as the box it is
	 * in. What is printed on it is its children's, in shares of its width (`cqi`), so it is one
	 * drawing at every size. A box too short for it gives it another shape (`--card-shape`).
	 */
	interface Props {
		/** What a screen reader calls it. */
		label: string;
		/** Face down. */
		back?: boolean;
		/** Its id, for tests. */
		id?: string;
		/** What is printed on it; near black when left out. */
		ink?: string;
		children?: Snippet;
	}

	let { label, back = false, id, ink = PLAYING_CARD.black, children }: Props = $props();
</script>

<span
	class="card"
	class:back
	role="img"
	aria-label={label}
	data-card={id}
	style:--card={PLAYING_CARD.card}
	style:--ink={ink}>{@render children?.()}</span
>

<style>
	.card {
		box-sizing: border-box;
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: var(--card-shape, 5 / 7);
		container-type: inline-size;
		overflow: hidden;
		border-radius: 8% / 5.7%;
		background: var(--card);
		box-shadow: var(--card-edge), var(--piece-shadow);
		color: var(--ink);
	}
	.back {
		background: var(--piece-back);
		box-shadow:
			inset 0 0 0 0.12rem var(--card),
			var(--piece-shadow);
	}
</style>
