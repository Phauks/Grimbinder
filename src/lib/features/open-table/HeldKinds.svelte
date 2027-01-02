<script lang="ts">
	import type { HeldKind } from '#lib/core/open-table/told.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import PieceFace from './PieceFace.svelte';
	import { ratioOf } from './piece-look.ts';

	/**
	 * How many there are of each kind of piece nobody here sees, by their backs: in someone's hand,
	 * or in a hidden area. Each back is `--kind-height` high, which the host says.
	 */
	interface Props {
		kinds: readonly HeldKind[];
	}
	let { kinds }: Props = $props();
</script>

<span class="kinds" aria-hidden="true">
	{#each kinds as { count, back, ...kind }, at (at)}
		<span class="kind" data-none={!count || undefined}>
			<span class="back" style:--ratio={ratioOf(kind)}
				><PieceFace piece={{ ...kind, face: back }} /></span
			><CountBadge {count} />
		</span>
	{/each}
</span>

<style>
	.kinds {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.6em;
	}
	.kind {
		display: flex;
		align-items: center;
		gap: 0.25em;
	}
	/* Kept in its place, so a first card moves nobody along. */
	.kind[data-none] {
		visibility: hidden;
	}
	/* Most are cards or tokens; a wide one is no wider than a few of those. */
	.back {
		--piece-width: min(calc(var(--kind-height) * var(--ratio)), calc(var(--kind-height) * 2));
		width: var(--piece-width);
		aspect-ratio: var(--ratio);
	}
</style>
