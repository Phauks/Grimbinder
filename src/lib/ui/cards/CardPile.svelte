<script lang="ts">
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import PictureCard from './PictureCard.svelte';

	/**
	 * A pile of face-down cards with its name and how many are in it, as wide as the box it is in.
	 * With none left, its place on the table.
	 */
	interface Props {
		name: string;
		count: number;
		/** The picture on the cards' backs. */
		picture?: string;
		testid?: string;
	}

	let { name, count, picture, testid }: Props = $props();
</script>

<div class="pile" data-many={count > 1 || undefined} data-testid={testid}>
	{#if count}<PictureCard {name} {picture} back />{:else}<span class="none">{name}</span>{/if}
	<span class="count"><CountBadge {count} warn /></span>
</div>

<style>
	.pile {
		position: relative;
		width: 100%;
		border-radius: 8% / 5.7%;
	}
	[data-many] {
		box-shadow: var(--piece-pile-shadow);
	}
	.none {
		box-sizing: border-box;
		display: grid;
		align-content: end;
		width: 100%;
		aspect-ratio: var(--card-shape, 5 / 7);
		padding-bottom: 0.3rem;
		border: 0.08rem dashed var(--on-surface-muted);
		border-radius: inherit;
		color: var(--on-surface-muted);
		font-size: 0.7rem;
		text-align: center;
	}
	.count {
		position: absolute;
		top: -0.5rem;
		right: -0.5rem;
		display: grid;
		border-radius: var(--radius-full);
		box-shadow: var(--button-ring);
		font-size: 0.85rem;
	}
</style>
