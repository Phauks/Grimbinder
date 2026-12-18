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
	.medallion {
		display: grid;
		flex: none;
		place-items: center;
		inline-size: calc(var(--u) * 5.5);
		block-size: calc(var(--u) * 5.5);
		border: var(--control-border);
		border-radius: 50%;
		background: var(--surface-raised);
		font-size: 1.1rem;
		overflow: hidden;
	}
	.medallion.earned {
		border-color: var(--heading);
		box-shadow: 0 0 0 0.12rem color-mix(in oklch, var(--heading) 35%, transparent);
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
