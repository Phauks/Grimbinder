<script lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';

	/**
	 * An achievement's medallion (Trevor, 2026-12-18): the character its set names for it, else
	 * the achievement icon, on a disc ringed in gold once earned, grey until then (state by
	 * icon and ring, not colour alone: a locked row also shows the lock).
	 */
	let { character, earned = true }: { character?: Character; earned?: boolean } = $props();
</script>

<span class="medallion" class:earned data-earned={earned ? '' : undefined}>
	{#if character}<CharacterPiece template="icon" {character} label="" />{:else}<Icon
			name="achievement"
		/>{/if}
</span>

<style>
	/* A row sets a smaller size on itself; the icon keeps its share of it. */
	.medallion {
		--size: var(--medallion-size, calc(var(--u) * 5.5));
		display: grid;
		flex: none;
		place-items: center;
		inline-size: var(--size);
		block-size: var(--size);
		border: var(--control-border);
		border-radius: 50%;
		background: var(--surface-raised);
		font-size: calc(var(--size) * 0.45);
		overflow: hidden;
	}
	.medallion.earned {
		border: 0.15rem solid var(--heading);
	}
	.medallion:not(.earned) {
		filter: grayscale(1);
		opacity: 0.55;
	}
	.medallion :global(img),
	.medallion :global(svg) {
		inline-size: 80%;
		block-size: 80%;
	}
</style>
